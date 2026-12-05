<?php
/**
 * REST-style API controller for the Digital Storefront Management System.
 * All database queries use PDO prepared statements, ACID transactions,
 * triggers (trg_UpdateOrderTotal), stored procedures (sp_GenerateSecureDownloadToken),
 * and views (customer_portal_view, revenue_analytics_view).
 */

require_once __DIR__ . '/db.php';

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = getDbConnection();
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => 'Database connection failed. Ensure MySQL is running and digital_storefront_db is imported.',
        'details' => $e->getMessage(),
    ], 500);
}

try {
    switch ($action) {
        case 'health':
            $info = $pdo->query('SELECT DATABASE() AS db_name, VERSION() AS mysql_version')->fetch();
            sendJson([
                'ok' => true,
                'mode' => 'mysql',
                'database' => $info['db_name'] ?? DB_NAME,
                'mysql_version' => $info['mysql_version'] ?? 'MySQL 8',
            ]);

        case 'catalog':
            handleCatalog($pdo);
            break;

        case 'portal':
            handlePortal($pdo);
            break;

        case 'checkout':
            requirePost($method);
            handleCheckout($pdo);
            break;

        case 'generate_token':
            requirePost($method);
            handleGenerateToken($pdo);
            break;

        case 'update_order_status':
            requirePost($method);
            handleUpdateOrderStatus($pdo);
            break;

        case 'admin_overview':
            handleAdminOverview($pdo);
            break;

        case 'update_price':
            requirePost($method);
            handleUpdatePrice($pdo);
            break;

        case 'add_product':
            requirePost($method);
            handleAddProduct($pdo);
            break;

        case 'add_asset':
            requirePost($method);
            handleAddAsset($pdo);
            break;

        case 'add_customer':
            requirePost($method);
            handleAddCustomer($pdo);
            break;

        case 'delete_customer':
            requirePost($method);
            handleDeleteCustomer($pdo);
            break;

        default:
            sendJson(['ok' => false, 'error' => 'Unknown API action.'], 404);
    }
} catch (PDOException $e) {
    $sqlState = (string) $e->getCode();
    sendJson([
        'ok' => false,
        'error' => $e->getMessage(),
        'sqlstate' => $sqlState,
    ], 400);
} catch (Throwable $e) {
    sendJson([
        'ok' => false,
        'error' => $e->getMessage(),
    ], 400);
}

function requirePost(string $method): void
{
    if ($method !== 'POST') {
        sendJson(['ok' => false, 'error' => 'Method not allowed. Use POST.'], 405);
    }
}

function handleCatalog(PDO $pdo): void
{
    $products = $pdo->query(
        'SELECT product_id, title, framework, base_price FROM products ORDER BY product_id ASC'
    )->fetchAll();

    $assets = $pdo->query(
        'SELECT asset_id, product_id, storage_url, version FROM digital_assets ORDER BY asset_id ASC'
    )->fetchAll();

    $assetsByProduct = [];
    foreach ($assets as $asset) {
        $pid = (int) $asset['product_id'];
        // Public catalog exposes clean file names and versions while keeping raw storage paths internal.
        $assetsByProduct[$pid][] = [
            'asset_id' => (int) $asset['asset_id'],
            'file_name' => basename($asset['storage_url']),
            'version' => $asset['version'],
        ];
    }

    $frameworks = [];
    foreach ($products as &$product) {
        $pid = (int) $product['product_id'];
        $product['product_id'] = $pid;
        $product['base_price'] = (float) $product['base_price'];
        $product['assets'] = $assetsByProduct[$pid] ?? [];
        $frameworks[$product['framework']] = true;
    }
    unset($product);

    sendJson([
        'ok' => true,
        'products' => $products,
        'frameworks' => array_keys($frameworks),
    ]);
}

function handlePortal(PDO $pdo): void
{
    $email = trim((string) ($_GET['email'] ?? ''));

    $customers = $pdo->query(
        'SELECT customer_id, email, created_at FROM customers ORDER BY customer_id ASC'
    )->fetchAll();

    if ($email === '' && count($customers) > 0) {
        $email = $customers[0]['email'];
    }

    if ($email === '') {
        sendJson([
            'ok' => true,
            'customers' => [],
            'customer' => null,
            'orders' => [],
            'downloads' => [],
        ]);
    }

    $custStmt = $pdo->prepare('SELECT customer_id, email, created_at FROM customers WHERE email = ? LIMIT 1');
    $custStmt->execute([$email]);
    $customer = $custStmt->fetch();

    if (!$customer) {
        sendJson([
            'ok' => true,
            'customers' => $customers,
            'customer' => null,
            'orders' => [],
            'downloads' => [],
            'message' => 'No customer account found for that email address.',
        ]);
    }

    $ordersStmt = $pdo->prepare(
        'SELECT order_id, payment_processor_id, total_amount, status, created_at
         FROM orders
         WHERE customer_id = ?
         ORDER BY order_id DESC'
    );
    $ordersStmt->execute([(int) $customer['customer_id']]);
    $orders = $ordersStmt->fetchAll();

    // Order line items summary so even orders without assets or pending orders show itemized details cleanly
    $itemStmt = $pdo->prepare(
        'SELECT oi.order_item_id, oi.order_id, oi.product_id, oi.price_at_purchase,
                p.title AS product_title, p.framework, p.base_price AS current_base_price
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.order_id
         JOIN products p ON oi.product_id = p.product_id
         WHERE o.customer_id = ?
         ORDER BY oi.order_id DESC, oi.order_item_id ASC'
    );
    $itemStmt->execute([(int) $customer['customer_id']]);
    $itemsByOrder = [];
    foreach ($itemStmt->fetchAll() as $item) {
        $itemsByOrder[(int) $item['order_id']][] = [
            'order_item_id' => (int) $item['order_item_id'],
            'product_id' => (int) $item['product_id'],
            'product_title' => $item['product_title'],
            'framework' => $item['framework'],
            'price_at_purchase' => (float) $item['price_at_purchase'],
            'current_base_price' => (float) $item['current_base_price'],
        ];
    }

    foreach ($orders as &$order) {
        $oid = (int) $order['order_id'];
        $order['order_id'] = $oid;
        $order['total_amount'] = (float) $order['total_amount'];
        $order['items'] = $itemsByOrder[$oid] ?? [];
    }
    unset($order);

    // Query customer_portal_view and resolve exact asset/order_item IDs without cartesian duplicates
    $portalStmt = $pdo->prepare(
        'SELECT o.order_id, o.status AS order_status,
                oi.order_item_id, oi.price_at_purchase,
                p.title AS product_name,
                da.asset_id, SUBSTRING_INDEX(da.storage_url, "/", -1) AS file_name, da.version,
                sd.download_id, sd.secure_token, sd.expires_at, sd.download_count,
                CASE WHEN sd.expires_at IS NOT NULL AND sd.expires_at > NOW() THEN 1 ELSE 0 END AS is_token_valid
         FROM orders o
         JOIN order_items oi ON o.order_id = oi.order_id
         JOIN products p ON oi.product_id = p.product_id
         JOIN digital_assets da ON p.product_id = da.product_id
         LEFT JOIN secure_downloads sd ON sd.download_id = (
             SELECT sd2.download_id
             FROM secure_downloads sd2
             WHERE sd2.order_item_id = oi.order_item_id AND sd2.asset_id = da.asset_id
             ORDER BY sd2.download_id DESC
             LIMIT 1
         )
         WHERE o.customer_id = ?
         ORDER BY o.order_id DESC, oi.order_item_id ASC, da.asset_id ASC'
    );
    $portalStmt->execute([(int) $customer['customer_id']]);
    $rawRows = $portalStmt->fetchAll();

    $downloads = [];
    foreach ($rawRows as $row) {
        $downloads[] = [
            'order_id' => (int) $row['order_id'],
            'order_status' => $row['order_status'],
            'order_item_id' => (int) $row['order_item_id'],
            'asset_id' => (int) $row['asset_id'],
            'product_name' => $row['product_name'],
            'file_name' => $row['file_name'],
            'version' => $row['version'],
            'price_at_purchase' => (float) $row['price_at_purchase'],
            'secure_token' => $row['secure_token'],
            'expires_at' => $row['expires_at'],
            'download_count' => $row['download_count'] !== null ? (int) $row['download_count'] : 0,
            'is_token_valid' => (int) $row['is_token_valid'] === 1,
        ];
    }

    sendJson([
        'ok' => true,
        'customers' => $customers,
        'customer' => $customer,
        'orders' => $orders,
        'downloads' => $downloads,
    ]);
}

function handleCheckout(PDO $pdo): void
{
    $body = getJsonBody();
    $email = strtolower(trim((string) ($body['email'] ?? '')));
    $paymentMethod = strtoupper(trim((string) ($body['payment_method'] ?? 'STRIPE')));
    $status = trim((string) ($body['status'] ?? 'Completed'));
    $items = $body['items'] ?? [];

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJson(['ok' => false, 'error' => 'Please provide a valid customer email address.'], 422);
    }
    if (!is_array($items) || count($items) === 0) {
        sendJson(['ok' => false, 'error' => 'Your cart is empty. Add at least one product before checking out.'], 422);
    }
    if (!in_array($status, ['Completed', 'Pending'], true)) {
        sendJson(['ok' => false, 'error' => 'Invalid initial order status.'], 422);
    }
    if (!in_array($paymentMethod, ['STRIPE', 'PAYPAL', 'CARD'], true)) {
        $paymentMethod = 'STRIPE';
    }

    $pdo->beginTransaction();
    try {
        // Look up existing customer or register new customer atomically
        $findCust = $pdo->prepare('SELECT customer_id FROM customers WHERE email = ? LIMIT 1');
        $findCust->execute([$email]);
        $custRow = $findCust->fetch();

        if ($custRow) {
            $customerId = (int) $custRow['customer_id'];
        } else {
            $insCust = $pdo->prepare('INSERT INTO customers (email) VALUES (?)');
            $insCust->execute([$email]);
            $customerId = (int) $pdo->lastInsertId();
        }

        $txnRef = sprintf('TXN_%s_%d', $paymentMethod, random_int(10000, 99999));

        $insOrder = $pdo->prepare(
            'INSERT INTO orders (customer_id, payment_processor_id, total_amount, status) VALUES (?, ?, 0.00, ?)'
        );
        $insOrder->execute([$customerId, $txnRef, $status]);
        $orderId = (int) $pdo->lastInsertId();

        $prodLookup = $pdo->prepare('SELECT product_id, title, base_price FROM products WHERE product_id = ? LIMIT 1');
        $insItem = $pdo->prepare(
            'INSERT INTO order_items (order_id, product_id, price_at_purchase) VALUES (?, ?, ?)'
        );

        foreach ($items as $item) {
            $productId = (int) ($item['product_id'] ?? 0);
            $prodLookup->execute([$productId]);
            $product = $prodLookup->fetch();
            if (!$product) {
                throw new RuntimeException('Selected product #' . $productId . ' no longer exists.');
            }
            // Snapshot current base_price into price_at_purchase; trg_UpdateOrderTotal recalculates Orders.total_amount
            $insItem->execute([$orderId, $productId, $product['base_price']]);
        }

        $pdo->commit();

        // Read back the order total computed by trg_UpdateOrderTotal
        $checkOrder = $pdo->prepare(
            'SELECT order_id, customer_id, payment_processor_id, total_amount, status, created_at FROM orders WHERE order_id = ?'
        );
        $checkOrder->execute([$orderId]);
        $createdOrder = $checkOrder->fetch();

        sendJson([
            'ok' => true,
            'message' => $status === 'Completed'
                ? 'Order #' . $orderId . ' completed! Purchase prices are locked and total was calculated automatically.'
                : 'Order #' . $orderId . ' saved as Pending. Complete payment in Customer Portal to unlock downloads.',
            'order' => $createdOrder,
            'email' => $email,
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function handleGenerateToken(PDO $pdo): void
{
    $body = getJsonBody();
    $orderItemId = (int) ($body['order_item_id'] ?? 0);
    $assetId = (int) ($body['asset_id'] ?? 0);

    if ($orderItemId <= 0 || $assetId <= 0) {
        sendJson(['ok' => false, 'error' => 'Invalid order item or asset identifier.'], 422);
    }

    try {
        $stmt = $pdo->prepare('CALL sp_GenerateSecureDownloadToken(?, ?)');
        $stmt->execute([$orderItemId, $assetId]);
        $result = $stmt->fetch();
        $stmt->closeCursor();

        sendJson([
            'ok' => true,
            'token' => $result['secure_access_token'] ?? null,
            'message' => $result['message'] ?? 'Token Created Successfully (Valid for 24 Hours)',
        ], 201);
    } catch (PDOException $e) {
        $sqlState = (string) $e->getCode();
        if ($sqlState === '45000' || strpos($e->getMessage(), 'Security Violation') !== false) {
            sendJson([
                'ok' => false,
                'error' => 'Security Violation: Cannot generate download token for an incomplete order.',
                'sqlstate' => '45000',
            ], 403);
        }
        throw $e;
    }
}

function handleUpdateOrderStatus(PDO $pdo): void
{
    $body = getJsonBody();
    $orderId = (int) ($body['order_id'] ?? 0);
    $status = trim((string) ($body['status'] ?? ''));

    if ($orderId <= 0 || !in_array($status, ['Pending', 'Completed', 'Cancelled'], true)) {
        sendJson(['ok' => false, 'error' => 'Invalid order ID or status.'], 422);
    }

    $stmt = $pdo->prepare('UPDATE orders SET status = ? WHERE order_id = ?');
    $stmt->execute([$status, $orderId]);

    if ($stmt->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT order_id FROM orders WHERE order_id = ?');
        $exists->execute([$orderId]);
        if (!$exists->fetch()) {
            sendJson(['ok' => false, 'error' => 'Order not found.'], 404);
        }
    }

    sendJson([
        'ok' => true,
        'message' => 'Order #' . $orderId . ' updated to ' . $status . '.',
    ]);
}

function handleAdminOverview(PDO $pdo): void
{
    $analytics = $pdo->query(
        'SELECT framework, total_units_sold, total_revenue FROM revenue_analytics_view ORDER BY total_revenue DESC'
    )->fetchAll();

    foreach ($analytics as &$row) {
        $row['total_units_sold'] = (int) $row['total_units_sold'];
        $row['total_revenue'] = (float) $row['total_revenue'];
    }
    unset($row);

    $summary = $pdo->query(
        'SELECT
            COUNT(*) AS total_orders,
            SUM(CASE WHEN status = "Completed" THEN 1 ELSE 0 END) AS completed_orders,
            IFNULL(SUM(CASE WHEN status = "Completed" THEN total_amount ELSE 0 END), 0.00) AS total_revenue
         FROM orders'
    )->fetch();

    $products = $pdo->query(
        'SELECT product_id, title, framework, base_price FROM products ORDER BY product_id ASC'
    )->fetchAll();

    $assets = $pdo->query(
        'SELECT asset_id, product_id, storage_url, version FROM digital_assets ORDER BY asset_id ASC'
    )->fetchAll();

    $assetsByProduct = [];
    foreach ($assets as $asset) {
        $assetsByProduct[(int) $asset['product_id']][] = [
            'asset_id' => (int) $asset['asset_id'],
            'storage_url' => $asset['storage_url'],
            'file_name' => basename($asset['storage_url']),
            'version' => $asset['version'],
        ];
    }

    foreach ($products as &$p) {
        $pid = (int) $p['product_id'];
        $p['product_id'] = $pid;
        $p['base_price'] = (float) $p['base_price'];
        $p['assets'] = $assetsByProduct[$pid] ?? [];
    }
    unset($p);

    $orders = $pdo->query(
        'SELECT o.order_id, o.customer_id, c.email, o.payment_processor_id, o.total_amount, o.status, o.created_at
         FROM orders o
         JOIN customers c ON o.customer_id = c.customer_id
         ORDER BY o.order_id DESC'
    )->fetchAll();

    $orderItems = $pdo->query(
        'SELECT oi.order_item_id, oi.order_id, oi.product_id, oi.price_at_purchase,
                p.title AS product_title, p.base_price AS current_base_price
         FROM order_items oi
         JOIN products p ON oi.product_id = p.product_id
         ORDER BY oi.order_item_id ASC'
    )->fetchAll();

    $itemsByOrder = [];
    foreach ($orderItems as $item) {
        $itemsByOrder[(int) $item['order_id']][] = [
            'order_item_id' => (int) $item['order_item_id'],
            'product_id' => (int) $item['product_id'],
            'product_title' => $item['product_title'],
            'price_at_purchase' => (float) $item['price_at_purchase'],
            'current_base_price' => (float) $item['current_base_price'],
        ];
    }

    foreach ($orders as &$o) {
        $oid = (int) $o['order_id'];
        $o['order_id'] = $oid;
        $o['total_amount'] = (float) $o['total_amount'];
        $o['items'] = $itemsByOrder[$oid] ?? [];
    }
    unset($o);

    $customers = $pdo->query(
        'SELECT c.customer_id, c.email, c.created_at, COUNT(o.order_id) AS order_count
         FROM customers c
         LEFT JOIN orders o ON c.customer_id = o.customer_id
         GROUP BY c.customer_id, c.email, c.created_at
         ORDER BY c.customer_id ASC'
    )->fetchAll();

    foreach ($customers as &$c) {
        $c['customer_id'] = (int) $c['customer_id'];
        $c['order_count'] = (int) $c['order_count'];
    }
    unset($c);

    sendJson([
        'ok' => true,
        'summary' => [
            'total_orders' => (int) ($summary['total_orders'] ?? 0),
            'completed_orders' => (int) ($summary['completed_orders'] ?? 0),
            'total_revenue' => (float) ($summary['total_revenue'] ?? 0),
            'total_customers' => count($customers),
            'total_products' => count($products),
        ],
        'analytics' => $analytics,
        'products' => $products,
        'orders' => $orders,
        'customers' => $customers,
    ]);
}

function handleUpdatePrice(PDO $pdo): void
{
    $body = getJsonBody();
    $productId = (int) ($body['product_id'] ?? 0);
    $basePrice = $body['base_price'] ?? null;

    if ($productId <= 0 || !is_numeric($basePrice) || (float) $basePrice < 0) {
        sendJson(['ok' => false, 'error' => 'Provide a valid product ID and non-negative price.'], 422);
    }

    $formattedPrice = number_format((float) $basePrice, 2, '.', '');
    $stmt = $pdo->prepare('UPDATE products SET base_price = ? WHERE product_id = ?');
    $stmt->execute([$formattedPrice, $productId]);

    sendJson([
        'ok' => true,
        'message' => 'Catalog price updated to $' . $formattedPrice . '. Existing historical order prices remain locked.',
    ]);
}

function handleAddProduct(PDO $pdo): void
{
    $body = getJsonBody();
    $title = trim((string) ($body['title'] ?? ''));
    $framework = trim((string) ($body['framework'] ?? ''));
    $basePrice = $body['base_price'] ?? null;
    $assetPath = trim((string) ($body['asset_path'] ?? ''));
    $assetVersion = trim((string) ($body['asset_version'] ?? 'v1.0'));

    if ($title === '' || $framework === '' || !is_numeric($basePrice) || (float) $basePrice < 0) {
        sendJson(['ok' => false, 'error' => 'Title, framework, and a non-negative price are required.'], 422);
    }

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('INSERT INTO products (title, framework, base_price) VALUES (?, ?, ?)');
        $stmt->execute([$title, $framework, number_format((float) $basePrice, 2, '.', '')]);
        $productId = (int) $pdo->lastInsertId();

        if ($assetPath !== '') {
            $normalizedUrl = '/' . ltrim($assetPath, '/');
            $ver = $assetVersion !== '' ? $assetVersion : 'v1.0';
            $assetStmt = $pdo->prepare('INSERT INTO digital_assets (product_id, storage_url, version) VALUES (?, ?, ?)');
            $assetStmt->execute([$productId, $normalizedUrl, $ver]);
        }

        $pdo->commit();
        sendJson([
            'ok' => true,
            'product_id' => $productId,
            'message' => 'Product "' . $title . '" added to catalog.',
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function handleAddAsset(PDO $pdo): void
{
    $body = getJsonBody();
    $productId = (int) ($body['product_id'] ?? 0);
    $storageUrl = trim((string) ($body['storage_url'] ?? ''));
    $version = trim((string) ($body['version'] ?? 'v1.0'));

    if ($productId <= 0 || $storageUrl === '') {
        sendJson(['ok' => false, 'error' => 'Product ID and file path are required.'], 422);
    }

    $normalizedUrl = '/' . ltrim($storageUrl, '/');
    if (strpos($normalizedUrl, '/storage/assets/') !== 0) {
        $normalizedUrl = '/storage/assets/' . basename($normalizedUrl);
    }

    $stmt = $pdo->prepare('INSERT INTO digital_assets (product_id, storage_url, version) VALUES (?, ?, ?)');
    $stmt->execute([$productId, $normalizedUrl, $version !== '' ? $version : 'v1.0']);

    sendJson([
        'ok' => true,
        'asset_id' => (int) $pdo->lastInsertId(),
        'message' => 'Asset file attached to product #' . $productId . '.',
    ], 201);
}

function handleAddCustomer(PDO $pdo): void
{
    $body = getJsonBody();
    $email = strtolower(trim((string) ($body['email'] ?? '')));

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        sendJson(['ok' => false, 'error' => 'Please enter a valid email address.'], 422);
    }

    try {
        $stmt = $pdo->prepare('INSERT INTO customers (email) VALUES (?)');
        $stmt->execute([$email]);
        sendJson([
            'ok' => true,
            'customer_id' => (int) $pdo->lastInsertId(),
            'message' => 'Customer "' . $email . '" registered.',
        ], 201);
    } catch (PDOException $e) {
        if ((string) $e->getCode() === '23000') {
            sendJson([
                'ok' => false,
                'error' => 'That email address is already registered (UNIQUE constraint).',
                'sqlstate' => '23000',
            ], 409);
        }
        throw $e;
    }
}

function handleDeleteCustomer(PDO $pdo): void
{
    $body = getJsonBody();
    $customerId = (int) ($body['customer_id'] ?? 0);

    if ($customerId <= 0) {
        sendJson(['ok' => false, 'error' => 'Invalid customer ID.'], 422);
    }

    try {
        $stmt = $pdo->prepare('DELETE FROM customers WHERE customer_id = ?');
        $stmt->execute([$customerId]);
        if ($stmt->rowCount() === 0) {
            sendJson(['ok' => false, 'error' => 'Customer record not found.'], 404);
        }
        sendJson([
            'ok' => true,
            'message' => 'Customer #' . $customerId . ' deleted cleanly (no dependent orders existed).',
        ]);
    } catch (PDOException $e) {
        if ((string) $e->getCode() === '23000') {
            sendJson([
                'ok' => false,
                'error' => 'Blocked by Foreign Key Protection (ON DELETE RESTRICT): This customer has existing orders and cannot be deleted.',
                'sqlstate' => '23000',
            ], 409);
        }
        throw $e;
    }
}

<?php
/**
 * Secure Tokenized File Delivery Endpoint.
 * Verifies 24-hour MD5 token validity and Completed order status before streaming
 * the requested digital asset without exposing internal storage paths.
 */

require_once __DIR__ . '/db.php';

$token = trim((string) ($_GET['token'] ?? ''));

if ($token === '') {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Missing download token.';
    exit;
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        'SELECT sd.download_id, sd.secure_token, sd.expires_at, sd.download_count,
                CASE WHEN sd.expires_at > NOW() THEN 1 ELSE 0 END AS is_valid,
                da.storage_url, da.version,
                oi.price_at_purchase,
                o.order_id, o.status AS order_status,
                p.title AS product_title, p.framework
         FROM secure_downloads sd
         JOIN digital_assets da ON sd.asset_id = da.asset_id
         JOIN order_items oi ON sd.order_item_id = oi.order_item_id
         JOIN orders o ON oi.order_id = o.order_id
         JOIN products p ON oi.product_id = p.product_id
         WHERE sd.secure_token = ?
         LIMIT 1'
    );
    $stmt->execute([$token]);
    $record = $stmt->fetch();

    if (!$record) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Invalid or unrecognized download token.';
        exit;
    }

    if ($record['order_status'] !== 'Completed') {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Access Denied: Order #' . $record['order_id'] . ' is not marked as Completed.';
        exit;
    }

    if ((int) $record['is_valid'] !== 1) {
        http_response_code(410);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Download Link Expired: This 24-hour token expired at ' . $record['expires_at'] . '. Please generate a new token from the Customer Portal.';
        exit;
    }

    // Record successful download hit
    $inc = $pdo->prepare('UPDATE secure_downloads SET download_count = download_count + 1 WHERE download_id = ?');
    $inc->execute([(int) $record['download_id']]);

    $fileName = basename($record['storage_url']);
    $projectRoot = realpath(dirname(__DIR__));
    $candidatePath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($record['storage_url'], '/'));
    $resolvedPath = realpath($candidatePath);
    $allowedRoot = realpath($projectRoot . DIRECTORY_SEPARATOR . 'storage');

    if ($resolvedPath && $allowedRoot && strpos($resolvedPath, $allowedRoot) === 0 && is_file($resolvedPath)) {
        header('Content-Type: application/octet-stream');
        header('Content-Disposition: attachment; filename="' . $fileName . '"');
        header('Content-Length: ' . filesize($resolvedPath));
        header('Cache-Control: no-store');
        readfile($resolvedPath);
        exit;
    }

    // Fallback delivery package if an admin-registered asset file is not stored physically on disk
    $manifest = implode("\r\n", [
        'Digital Storefront Management System - Verified Asset Delivery',
        '==============================================================',
        'Product: ' . $record['product_title'] . ' (' . $record['framework'] . ')',
        'Asset File: ' . $fileName,
        'Version: ' . $record['version'],
        'Order ID: #' . $record['order_id'],
        'Locked Purchase Price: $' . number_format((float) $record['price_at_purchase'], 2),
        'Verified Token: ' . $record['secure_token'],
        'Token Expires At: ' . $record['expires_at'],
    ]) . "\r\n";

    header('Content-Type: text/plain; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fileName . '.txt"');
    header('Content-Length: ' . strlen($manifest));
    header('Cache-Control: no-store');
    echo $manifest;
} catch (Throwable $e) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Download service error: ' . $e->getMessage();
}

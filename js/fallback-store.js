/**
 * Static Preview Fallback Store
 * Automatically used only when PHP/MySQL is unavailable (e.g., GitHub Pages static hosting).
 * Mirrors the exact schema, constraints, triggers, and stored procedures of digital_storefront_db.sql.
 */
(function (global) {
    'use strict';

    const STORAGE_KEY = 'devvault_preview_db_v1';

    function createSeedData() {
        const now = new Date();
        const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        const fmtNow = formatSqlDateTime(now);
        const fmtExp = formatSqlDateTime(expires);

        return {
            nextIds: {
                customers: 4,
                products: 4,
                digital_assets: 5,
                orders: 3,
                order_items: 3,
                secure_downloads: 2,
            },
            customers: [
                { customer_id: 1, email: 'shariq@hitms.edu.pk', created_at: fmtNow },
                { customer_id: 2, email: 'sami@hitms.edu.pk', created_at: fmtNow },
                { customer_id: 3, email: 'neha@hitms.edu.pk', created_at: fmtNow },
            ],
            products: [
                { product_id: 1, title: 'E-Commerce Admin Dashboard', framework: 'React / Tailwind', base_price: 99.99 },
                { product_id: 2, title: 'Fintech Mobile App UI Kit', framework: 'Flutter', base_price: 29.99 },
                { product_id: 3, title: 'SAAS Landing Page Template', framework: 'Bootstrap 5', base_price: 19.99 },
            ],
            digital_assets: [
                { asset_id: 1, product_id: 1, storage_url: '/storage/assets/react_admin_v1.zip', version: 'v1.0' },
                { asset_id: 2, product_id: 1, storage_url: '/storage/assets/react_admin_docs.pdf', version: 'v1.0' },
                { asset_id: 3, product_id: 2, storage_url: '/storage/assets/flutter_ui_kit_v2.zip', version: 'v2.1' },
                { asset_id: 4, product_id: 3, storage_url: '/storage/assets/bootstrap_landing_v1.zip', version: 'v1.0' },
            ],
            orders: [
                {
                    order_id: 1,
                    customer_id: 1,
                    payment_processor_id: 'TXN_STRIPE_98765',
                    total_amount: 79.98,
                    status: 'Completed',
                    created_at: fmtNow,
                },
                {
                    order_id: 2,
                    customer_id: 2,
                    payment_processor_id: 'TXN_PAYPAL_43210',
                    total_amount: 0.00,
                    status: 'Pending',
                    created_at: fmtNow,
                },
            ],
            order_items: [
                { order_item_id: 1, order_id: 1, product_id: 1, price_at_purchase: 49.99 },
                { order_item_id: 2, order_id: 1, product_id: 2, price_at_purchase: 29.99 },
            ],
            secure_downloads: [
                {
                    download_id: 1,
                    order_item_id: 1,
                    asset_id: 1,
                    secure_token: 'e654315d0eb0eae8e9d3390b004d9216',
                    expires_at: fmtExp,
                    download_count: 0,
                },
            ],
        };
    }

    function formatSqlDateTime(date) {
        const pad = (n) => String(n).padStart(2, '0');
        return (
            date.getFullYear() + '-' +
            pad(date.getMonth() + 1) + '-' +
            pad(date.getDate()) + ' ' +
            pad(date.getHours()) + ':' +
            pad(date.getMinutes()) + ':' +
            pad(date.getSeconds())
        );
    }

    function loadDb() {
        try {
            const raw = global.localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                const seed = createSeedData();
                saveDb(seed);
                return seed;
            }
            return JSON.parse(raw);
        } catch (err) {
            return createSeedData();
        }
    }

    function saveDb(db) {
        try {
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
        } catch (err) {
            // Ignore storage quota errors in restricted browsing modes
        }
    }

    function basename(path) {
        const parts = String(path || '').split('/');
        return parts[parts.length - 1] || 'asset_bundle.zip';
    }

    function randomHexToken() {
        const chars = '0123456789abcdef';
        let out = '';
        for (let i = 0; i < 32; i += 1) {
            out += chars[Math.floor(Math.random() * chars.length)];
        }
        return out;
    }

    function recalculateOrderTotal(db, orderId) {
        const total = db.order_items
            .filter((item) => item.order_id === orderId)
            .reduce((sum, item) => sum + Number(item.price_at_purchase), 0);
        const order = db.orders.find((o) => o.order_id === orderId);
        if (order) {
            order.total_amount = Number(total.toFixed(2));
        }
    }

    const FallbackStore = {
        reset() {
            const seed = createSeedData();
            saveDb(seed);
            return seed;
        },

        request(action, params = {}, body = null) {
            const db = loadDb();

            switch (action) {
                case 'catalog': {
                    const products = db.products.map((p) => ({
                        ...p,
                        assets: db.digital_assets
                            .filter((a) => a.product_id === p.product_id)
                            .map((a) => ({
                                asset_id: a.asset_id,
                                file_name: basename(a.storage_url),
                                version: a.version,
                            })),
                    }));
                    const frameworks = Array.from(new Set(products.map((p) => p.framework)));
                    return { ok: true, products, frameworks };
                }

                case 'portal': {
                    let email = String(params.email || '').trim().toLowerCase();
                    if (!email && db.customers.length > 0) {
                        email = db.customers[0].email;
                    }
                    const customer = db.customers.find((c) => c.email.toLowerCase() === email) || null;
                    if (!customer) {
                        return {
                            ok: true,
                            customers: db.customers,
                            customer: null,
                            orders: [],
                            downloads: [],
                            message: 'No customer account found for that email address.',
                        };
                    }

                    const orders = db.orders
                        .filter((o) => o.customer_id === customer.customer_id)
                        .slice()
                        .sort((a, b) => b.order_id - a.order_id)
                        .map((o) => ({
                            ...o,
                            items: db.order_items
                                .filter((oi) => oi.order_id === o.order_id)
                                .map((oi) => {
                                    const prod = db.products.find((p) => p.product_id === oi.product_id);
                                    return {
                                        order_item_id: oi.order_item_id,
                                        product_id: oi.product_id,
                                        product_title: prod ? prod.title : 'Product',
                                        framework: prod ? prod.framework : '',
                                        price_at_purchase: Number(oi.price_at_purchase),
                                        current_base_price: prod ? Number(prod.base_price) : 0,
                                    };
                                }),
                        }));

                    const nowMs = Date.now();
                    const downloads = [];
                    orders.forEach((o) => {
                        o.items.forEach((oi) => {
                            const assets = db.digital_assets.filter((a) => a.product_id === oi.product_id);
                            assets.forEach((asset) => {
                                const tokens = db.secure_downloads.filter(
                                    (sd) => sd.order_item_id === oi.order_item_id && sd.asset_id === asset.asset_id
                                );
                                if (tokens.length === 0) {
                                    downloads.push({
                                        order_id: o.order_id,
                                        order_status: o.status,
                                        order_item_id: oi.order_item_id,
                                        asset_id: asset.asset_id,
                                        product_name: oi.product_title,
                                        file_name: basename(asset.storage_url),
                                        version: asset.version,
                                        price_at_purchase: oi.price_at_purchase,
                                        secure_token: null,
                                        expires_at: null,
                                        download_count: 0,
                                        is_token_valid: false,
                                    });
                                } else {
                                    const latest = tokens[tokens.length - 1];
                                    const expMs = new Date(latest.expires_at.replace(' ', 'T')).getTime();
                                    downloads.push({
                                        order_id: o.order_id,
                                        order_status: o.status,
                                        order_item_id: oi.order_item_id,
                                        asset_id: asset.asset_id,
                                        product_name: oi.product_title,
                                        file_name: basename(asset.storage_url),
                                        version: asset.version,
                                        price_at_purchase: oi.price_at_purchase,
                                        secure_token: latest.secure_token,
                                        expires_at: latest.expires_at,
                                        download_count: latest.download_count,
                                        is_token_valid: expMs > nowMs,
                                    });
                                }
                            });
                        });
                    });

                    return {
                        ok: true,
                        customers: db.customers,
                        customer,
                        orders,
                        downloads,
                    };
                }

                case 'checkout': {
                    const email = String(body.email || '').trim().toLowerCase();
                    const status = body.status === 'Pending' ? 'Pending' : 'Completed';
                    const paymentMethod = String(body.payment_method || 'STRIPE').toUpperCase();
                    const items = Array.isArray(body.items) ? body.items : [];

                    if (!email || !email.includes('@')) {
                        return { ok: false, error: 'Please provide a valid customer email address.' };
                    }
                    if (items.length === 0) {
                        return { ok: false, error: 'Your cart is empty.' };
                    }

                    let customer = db.customers.find((c) => c.email.toLowerCase() === email);
                    if (!customer) {
                        customer = {
                            customer_id: db.nextIds.customers++,
                            email,
                            created_at: formatSqlDateTime(new Date()),
                        };
                        db.customers.push(customer);
                    }

                    const orderId = db.nextIds.orders++;
                    const txn = 'TXN_' + paymentMethod + '_' + Math.floor(10000 + Math.random() * 90000);
                    const order = {
                        order_id: orderId,
                        customer_id: customer.customer_id,
                        payment_processor_id: txn,
                        total_amount: 0,
                        status,
                        created_at: formatSqlDateTime(new Date()),
                    };
                    db.orders.push(order);

                    for (const item of items) {
                        const prod = db.products.find((p) => p.product_id === Number(item.product_id));
                        if (!prod) {
                            return { ok: false, error: 'Selected product no longer exists.' };
                        }
                        db.order_items.push({
                            order_item_id: db.nextIds.order_items++,
                            order_id: orderId,
                            product_id: prod.product_id,
                            price_at_purchase: Number(prod.base_price),
                        });
                    }

                    recalculateOrderTotal(db, orderId);
                    saveDb(db);

                    return {
                        ok: true,
                        message: status === 'Completed'
                            ? `Order #${orderId} completed! Purchase prices are locked and total was calculated automatically.`
                            : `Order #${orderId} saved as Pending. Complete payment in Customer Portal to unlock downloads.`,
                        order,
                        email,
                    };
                }

                case 'generate_token': {
                    const orderItemId = Number(body.order_item_id);
                    const assetId = Number(body.asset_id);
                    const oi = db.order_items.find((x) => x.order_item_id === orderItemId);
                    const order = oi ? db.orders.find((o) => o.order_id === oi.order_id) : null;

                    if (!order || order.status !== 'Completed') {
                        return {
                            ok: false,
                            error: 'Security Violation: Cannot generate download token for an incomplete order.',
                            sqlstate: '45000',
                        };
                    }

                    const token = randomHexToken();
                    const expires = formatSqlDateTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
                    db.secure_downloads.push({
                        download_id: db.nextIds.secure_downloads++,
                        order_item_id: orderItemId,
                        asset_id: assetId,
                        secure_token: token,
                        expires_at: expires,
                        download_count: 0,
                    });
                    saveDb(db);

                    return {
                        ok: true,
                        token,
                        message: 'Token Created Successfully (Valid for 24 Hours)',
                    };
                }

                case 'update_order_status': {
                    const orderId = Number(body.order_id);
                    const order = db.orders.find((o) => o.order_id === orderId);
                    if (!order) {
                        return { ok: false, error: 'Order not found.' };
                    }
                    order.status = body.status;
                    saveDb(db);
                    return { ok: true, message: `Order #${orderId} updated to ${body.status}.` };
                }

                case 'admin_overview': {
                    const completedOrderIds = new Set(
                        db.orders.filter((o) => o.status === 'Completed').map((o) => o.order_id)
                    );
                    const analyticsMap = {};
                    db.order_items.forEach((oi) => {
                        if (!completedOrderIds.has(oi.order_id)) return;
                        const prod = db.products.find((p) => p.product_id === oi.product_id);
                        if (!prod) return;
                        if (!analyticsMap[prod.framework]) {
                            analyticsMap[prod.framework] = {
                                framework: prod.framework,
                                total_units_sold: 0,
                                total_revenue: 0,
                            };
                        }
                        analyticsMap[prod.framework].total_units_sold += 1;
                        analyticsMap[prod.framework].total_revenue += Number(oi.price_at_purchase);
                    });

                    const analytics = Object.values(analyticsMap)
                        .map((a) => ({ ...a, total_revenue: Number(a.total_revenue.toFixed(2)) }))
                        .sort((a, b) => b.total_revenue - a.total_revenue);

                    const totalRevenue = db.orders
                        .filter((o) => o.status === 'Completed')
                        .reduce((s, o) => s + Number(o.total_amount), 0);

                    const products = db.products.map((p) => ({
                        ...p,
                        assets: db.digital_assets
                            .filter((a) => a.product_id === p.product_id)
                            .map((a) => ({ ...a, file_name: basename(a.storage_url) })),
                    }));

                    const orders = db.orders
                        .slice()
                        .sort((a, b) => b.order_id - a.order_id)
                        .map((o) => {
                            const cust = db.customers.find((c) => c.customer_id === o.customer_id);
                            return {
                                ...o,
                                email: cust ? cust.email : 'unknown',
                                items: db.order_items
                                    .filter((oi) => oi.order_id === o.order_id)
                                    .map((oi) => {
                                        const prod = db.products.find((p) => p.product_id === oi.product_id);
                                        return {
                                            ...oi,
                                            product_title: prod ? prod.title : 'Product',
                                            current_base_price: prod ? Number(prod.base_price) : 0,
                                        };
                                    }),
                            };
                        });

                    const customers = db.customers.map((c) => ({
                        ...c,
                        order_count: db.orders.filter((o) => o.customer_id === c.customer_id).length,
                    }));

                    return {
                        ok: true,
                        summary: {
                            total_orders: db.orders.length,
                            completed_orders: completedOrderIds.size,
                            total_revenue: Number(totalRevenue.toFixed(2)),
                            total_customers: customers.length,
                            total_products: products.length,
                        },
                        analytics,
                        products,
                        orders,
                        customers,
                    };
                }

                case 'update_price': {
                    const pid = Number(body.product_id);
                    const price = Number(body.base_price);
                    if (Number.isNaN(price) || price < 0) {
                        return { ok: false, error: 'Provide a valid non-negative price.' };
                    }
                    const prod = db.products.find((p) => p.product_id === pid);
                    if (!prod) {
                        return { ok: false, error: 'Product not found.' };
                    }
                    prod.base_price = Number(price.toFixed(2));
                    saveDb(db);
                    return {
                        ok: true,
                        message: `Catalog price updated to $${prod.base_price.toFixed(2)}. Existing historical order prices remain locked.`,
                    };
                }

                case 'add_product': {
                    const title = String(body.title || '').trim();
                    const framework = String(body.framework || '').trim();
                    const price = Number(body.base_price);
                    const assetPath = String(body.asset_path || '').trim();
                    const version = String(body.asset_version || 'v1.0').trim() || 'v1.0';
                    if (!title || !framework || Number.isNaN(price) || price < 0) {
                        return { ok: false, error: 'Title, framework, and a non-negative price are required.' };
                    }
                    const pid = db.nextIds.products++;
                    db.products.push({
                        product_id: pid,
                        title,
                        framework,
                        base_price: Number(price.toFixed(2)),
                    });
                    if (assetPath) {
                        db.digital_assets.push({
                            asset_id: db.nextIds.digital_assets++,
                            product_id: pid,
                            storage_url: '/storage/assets/' + basename(assetPath),
                            version,
                        });
                    }
                    saveDb(db);
                    return { ok: true, product_id: pid, message: `Product "${title}" added to catalog.` };
                }

                case 'add_asset': {
                    const pid = Number(body.product_id);
                    const storageUrl = String(body.storage_url || '').trim();
                    const version = String(body.version || 'v1.0').trim() || 'v1.0';
                    if (!pid || !storageUrl) {
                        return { ok: false, error: 'Product ID and file name are required.' };
                    }
                    const aid = db.nextIds.digital_assets++;
                    db.digital_assets.push({
                        asset_id: aid,
                        product_id: pid,
                        storage_url: '/storage/assets/' + basename(storageUrl),
                        version,
                    });
                    saveDb(db);
                    return { ok: true, asset_id: aid, message: `Asset file attached to product #${pid}.` };
                }

                case 'add_customer': {
                    const email = String(body.email || '').trim().toLowerCase();
                    if (!email || !email.includes('@')) {
                        return { ok: false, error: 'Please enter a valid email address.' };
                    }
                    if (db.customers.some((c) => c.email.toLowerCase() === email)) {
                        return {
                            ok: false,
                            error: 'That email address is already registered (UNIQUE constraint).',
                            sqlstate: '23000',
                        };
                    }
                    const cid = db.nextIds.customers++;
                    db.customers.push({
                        customer_id: cid,
                        email,
                        created_at: formatSqlDateTime(new Date()),
                    });
                    saveDb(db);
                    return { ok: true, customer_id: cid, message: `Customer "${email}" registered.` };
                }

                case 'delete_customer': {
                    const cid = Number(body.customer_id);
                    const hasOrders = db.orders.some((o) => o.customer_id === cid);
                    if (hasOrders) {
                        return {
                            ok: false,
                            error: 'Blocked by Foreign Key Protection (ON DELETE RESTRICT): This customer has existing orders and cannot be deleted.',
                            sqlstate: '23000',
                        };
                    }
                    const idx = db.customers.findIndex((c) => c.customer_id === cid);
                    if (idx === -1) {
                        return { ok: false, error: 'Customer record not found.' };
                    }
                    db.customers.splice(idx, 1);
                    saveDb(db);
                    return { ok: true, message: `Customer #${cid} deleted cleanly (no dependent orders existed).` };
                }

                default:
                    return { ok: false, error: 'Unknown action.' };
            }
        },

        downloadByToken(token) {
            const db = loadDb();
            const record = db.secure_downloads.find((sd) => sd.secure_token === token);
            if (!record) {
                return { ok: false, error: 'Invalid or unrecognized download token.' };
            }
            const oi = db.order_items.find((x) => x.order_item_id === record.order_item_id);
            const order = oi ? db.orders.find((o) => o.order_id === oi.order_id) : null;
            if (!order || order.status !== 'Completed') {
                return { ok: false, error: 'Access Denied: Parent order is not marked as Completed.' };
            }
            const expMs = new Date(record.expires_at.replace(' ', 'T')).getTime();
            if (expMs <= Date.now()) {
                return { ok: false, error: 'Download link expired. Generate a fresh 24-hour link.' };
            }
            const asset = db.digital_assets.find((a) => a.asset_id === record.asset_id);
            const product = oi ? db.products.find((p) => p.product_id === oi.product_id) : null;

            record.download_count += 1;
            saveDb(db);

            const fileName = asset ? basename(asset.storage_url) : 'package.zip';
            const content = [
                'DevVault Digital Storefront - Verified Asset Delivery (Static Preview)',
                '======================================================================',
                `Product: ${product ? product.title : 'Template'}`,
                `Asset File: ${fileName} (${asset ? asset.version : 'v1.0'})`,
                `Order ID: #${order.order_id}`,
                `Locked Purchase Price: $${oi ? Number(oi.price_at_purchase).toFixed(2) : '0.00'}`,
                `Verified Token: ${record.secure_token}`,
                `Expires At: ${record.expires_at}`,
            ].join('\n');

            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName + '.txt';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            return { ok: true, message: `Downloaded ${fileName}` };
        },
    };

    global.DevVaultFallback = FallbackStore;
})(window);

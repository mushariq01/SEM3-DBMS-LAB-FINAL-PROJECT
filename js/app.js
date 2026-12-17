/**
 * DevVault Frontend Controller
 * Automatically connects to PHP 8 PDO + MySQL (XAMPP) when hosted on a PHP server,
 * and falls back cleanly to Static Preview mode on GitHub Pages.
 */
(function () {
    'use strict';

    const CART_STORAGE_KEY = 'devvault_cart_v1';

    const state = {
        mode: 'checking', // 'mysql' | 'preview'
        activeTab: 'home',
        products: [],
        frameworks: [],
        selectedFramework: 'ALL',
        searchTerm: '',
        cart: loadCart(),
        portalEmail: 'shariq@hitms.edu.pk',
        modalProductId: null,
    };

    const el = {
        navLinks: document.querySelectorAll('.nav-link'),
        tabPanels: document.querySelectorAll('.tab-panel'),
        toastRegion: document.getElementById('toastRegion'),

        catalogSearch: document.getElementById('catalogSearch'),
        frameworkFilters: document.getElementById('frameworkFilters'),
        catalogGrid: document.getElementById('catalogGrid'),

        portalLookupForm: document.getElementById('portalLookupForm'),
        portalEmailInput: document.getElementById('portalEmailInput'),
        quickAccounts: document.getElementById('quickAccounts'),
        portalFeedback: document.getElementById('portalFeedback'),
        portalCustomerMeta: document.getElementById('portalCustomerMeta'),
        portalOrdersList: document.getElementById('portalOrdersList'),
        portalDownloadsList: document.getElementById('portalDownloadsList'),

        adminKpis: document.getElementById('adminKpis'),
        analyticsContainer: document.getElementById('analyticsContainer'),
        addProductForm: document.getElementById('addProductForm'),
        adminProductsList: document.getElementById('adminProductsList'),
        adminOrdersList: document.getElementById('adminOrdersList'),
        addCustomerForm: document.getElementById('addCustomerForm'),
        adminCustomersList: document.getElementById('adminCustomersList'),

        openCartBtn: document.getElementById('openCartBtn'),
        closeCartBtn: document.getElementById('closeCartBtn'),
        cartOverlay: document.getElementById('cartOverlay'),
        cartDrawer: document.getElementById('cartDrawer'),
        cartCount: document.getElementById('cartCount'),
        cartItems: document.getElementById('cartItems'),
        cartTotal: document.getElementById('cartTotal'),
        checkoutForm: document.getElementById('checkoutForm'),
        checkoutEmail: document.getElementById('checkoutEmail'),
        checkoutPayment: document.getElementById('checkoutPayment'),
        checkoutStatus: document.getElementById('checkoutStatus'),

        filesModal: document.getElementById('filesModal'),
        filesModalTitle: document.getElementById('filesModalTitle'),
        filesModalSubtitle: document.getElementById('filesModalSubtitle'),
        filesModalBody: document.getElementById('filesModalBody'),
        closeFilesModal: document.getElementById('closeFilesModal'),
        closeFilesModalBtn: document.getElementById('closeFilesModalBtn'),
        modalAddToCartBtn: document.getElementById('modalAddToCartBtn'),

        modeDot: document.getElementById('modeDot'),
        modeLabel: document.getElementById('modeLabel'),
        resetPreviewBtn: document.getElementById('resetPreviewBtn'),
    };

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatCurrency(value) {
        return '$' + Number(value || 0).toFixed(2);
    }

    function loadCart() {
        try {
            const raw = sessionStorage.getItem(CART_STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch (err) {
            return [];
        }
    }

    function saveCart() {
        try {
            sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
        } catch (err) {
            // Ignore session storage errors
        }
    }

    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = 'toast' + (type === 'error' ? ' is-error' : type === 'success' ? ' is-success' : '');
        toast.textContent = message;
        el.toastRegion.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, 4200);
    }

    function setPortalFeedback(message, type = 'error') {
        if (!message) {
            el.portalFeedback.hidden = true;
            el.portalFeedback.textContent = '';
            return;
        }
        el.portalFeedback.hidden = false;
        el.portalFeedback.className = 'inline-alert ' + (type === 'success' ? 'is-success' : 'is-error');
        el.portalFeedback.textContent = message;
    }

    async function detectBackendMode() {
        if (window.location.protocol === 'file:') {
            setMode('preview');
            return;
        }
        try {
            const res = await fetch('api/index.php?action=health', { cache: 'no-store' });
            const text = await res.text();
            const data = JSON.parse(text);
            if (res.ok && data && data.ok && data.mode === 'mysql') {
                setMode('mysql', data.database);
                return;
            }
        } catch (err) {
            // Fallback to static preview mode when PHP backend is absent (e.g., GitHub Pages)
        }
        setMode('preview');
    }

    function setMode(mode, dbName = 'digital_storefront_db') {
        state.mode = mode;
        if (mode === 'mysql') {
            el.modeDot.className = 'status-dot is-live';
            el.modeLabel.textContent = `Connected: MySQL (${dbName})`;
            el.resetPreviewBtn.hidden = true;
        } else {
            el.modeDot.className = 'status-dot is-preview';
            el.modeLabel.textContent = 'Static Preview Mode (GitHub Pages / Offline)';
            el.resetPreviewBtn.hidden = false;
        }
    }

    async function apiCall(action, options = {}) {
        const { method = 'GET', params = {}, body = null } = options;

        if (state.mode === 'preview') {
            return window.DevVaultFallback.request(action, params, body);
        }

        const qs = new URLSearchParams({ action, ...params }).toString();
        const fetchOpts = {
            method,
            headers: { 'Content-Type': 'application/json' },
        };
        if (body !== null) {
            fetchOpts.body = JSON.stringify(body);
        }

        const response = await fetch(`api/index.php?${qs}`, fetchOpts);
        const data = await response.json();
        return data;
    }

    /* ==================== Tab Routing ==================== */
    function switchTab(tabName) {
        if (!['home', 'storefront', 'portal', 'admin'].includes(tabName)) {
            tabName = 'home';
        }
        document.body.classList.toggle('on-cover', tabName === 'home');
        state.activeTab = tabName;

        el.navLinks.forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.tab === tabName);
        });
        el.tabPanels.forEach((panel) => {
            panel.classList.toggle('is-active', panel.id === `tab-${tabName}`);
        });

        if (window.location.hash !== `#${tabName}` && (tabName !== 'home' || window.location.hash)) {
            history.replaceState(null, '', `#${tabName}`);
        }

        if (tabName === 'storefront') {
            loadCatalog();
        } else if (tabName === 'portal') {
            loadPortal(state.portalEmail);
        } else if (tabName === 'admin') {
            loadAdminOverview();
        }
    }

    /* ==================== Storefront Catalog ==================== */
    async function loadCatalog() {
        const data = await apiCall('catalog');
        if (!data.ok) {
            showToast(data.error || 'Could not load catalog.', 'error');
            return;
        }
        state.products = data.products || [];
        state.frameworks = data.frameworks || [];
        renderFrameworkFilters();
        renderCatalogGrid();
    }

    function renderFrameworkFilters() {
        const pills = [
            `<button type="button" class="pill ${state.selectedFramework === 'ALL' ? 'is-active' : ''}" data-framework="ALL">All Frameworks</button>`,
        ];
        state.frameworks.forEach((fw) => {
            const active = state.selectedFramework === fw ? 'is-active' : '';
            pills.push(
                `<button type="button" class="pill ${active}" data-framework="${escapeHtml(fw)}">${escapeHtml(fw)}</button>`
            );
        });
        el.frameworkFilters.innerHTML = pills.join('');
    }

    function renderCatalogGrid() {
        const q = state.searchTerm.trim().toLowerCase();
        const filtered = state.products.filter((p) => {
            const matchesFramework = state.selectedFramework === 'ALL' || p.framework === state.selectedFramework;
            const matchesQuery =
                !q ||
                p.title.toLowerCase().includes(q) ||
                p.framework.toLowerCase().includes(q);
            return matchesFramework && matchesQuery;
        });

        if (filtered.length === 0) {
            el.catalogGrid.innerHTML = '<div class="empty-state">No digital products match your current filter.</div>';
            return;
        }

        el.catalogGrid.innerHTML = filtered
            .map((product) => {
                const assets = product.assets || [];
                const assetLines = assets.length
                    ? assets
                          .map(
                              (a) => `
                        <div class="asset-line">
                            <span class="asset-name">${escapeHtml(a.file_name)}</span>
                            <span class="mono">${escapeHtml(a.version)}</span>
                        </div>`
                          )
                          .join('')
                    : '<div class="asset-line"><span>No files attached yet</span></div>';

                return `
                    <article class="product-card">
                        <img class="preview" src="images/${({1:'dashboard', 2:'mobile', 3:'landing'})[product.product_id] || 'vault'}.svg" alt="">
                        <div>
                            <div class="product-top">
                                <span class="badge badge-framework">${escapeHtml(product.framework)}</span>
                                <span class="product-price">${formatCurrency(product.base_price)}</span>
                            </div>
                            <h3 class="product-title">${escapeHtml(product.title)}</h3>
                        </div>

                        <div class="asset-preview">
                            <span class="asset-preview-label">Bundled Assets (${assets.length} ${assets.length === 1 ? 'file' : 'files'})</span>
                            <div class="asset-chips">${assetLines}</div>
                        </div>

                        <div class="product-actions">
                            <button type="button" class="btn btn-secondary btn-sm" data-view-files="${product.product_id}">View Files</button>
                            <button type="button" class="btn btn-primary btn-sm" data-add-cart="${product.product_id}">Add to Cart</button>
                        </div>
                    </article>
                `;
            })
            .join('');
    }

    function openFilesModal(productId) {
        const product = state.products.find((p) => Number(p.product_id) === Number(productId));
        if (!product) return;
        state.modalProductId = product.product_id;
        el.filesModalTitle.textContent = product.title;
        el.filesModalSubtitle.textContent = `${product.framework} · ${formatCurrency(product.base_price)}`;

        const assets = product.assets || [];
        if (assets.length === 0) {
            el.filesModalBody.innerHTML = '<div class="empty-state">No digital asset files attached to this product yet.</div>';
        } else {
            el.filesModalBody.innerHTML = assets
                .map(
                    (a) => `
                <div class="customer-row row-between">
                    <div>
                        <div class="mono"><strong>${escapeHtml(a.file_name)}</strong></div>
                        <div class="muted-text">Version ${escapeHtml(a.version)}</div>
                    </div>
                    <span class="badge badge-completed">Protected Link</span>
                </div>`
                )
                .join('');
        }
        el.filesModal.hidden = false;
    }

    function closeFilesModal() {
        el.filesModal.hidden = true;
        state.modalProductId = null;
    }

    /* ==================== Cart & Checkout ==================== */
    function addToCart(productId) {
        const product = state.products.find((p) => Number(p.product_id) === Number(productId));
        if (!product) return;

        if (state.cart.some((item) => Number(item.product_id) === Number(product.product_id))) {
            showToast(`"${product.title}" is already in your cart.`);
            openCartDrawer();
            return;
        }

        state.cart.push({
            product_id: product.product_id,
            title: product.title,
            framework: product.framework,
            base_price: Number(product.base_price),
        });
        saveCart();
        renderCart();
        showToast(`Added "${product.title}" to cart.`, 'success');
    }

    function removeFromCart(productId) {
        state.cart = state.cart.filter((item) => Number(item.product_id) !== Number(productId));
        saveCart();
        renderCart();
    }

    function renderCart() {
        el.cartCount.textContent = String(state.cart.length);

        const total = state.cart.reduce((sum, item) => sum + Number(item.base_price), 0);
        el.cartTotal.textContent = formatCurrency(total);

        if (state.cart.length === 0) {
            el.cartItems.innerHTML = '<div class="empty-state">Your cart is empty. Add templates from the Storefront.</div>';
            return;
        }

        el.cartItems.innerHTML = state.cart
            .map(
                (item) => `
            <div class="cart-item-row">
                <div>
                    <div><strong>${escapeHtml(item.title)}</strong></div>
                    <div class="muted-text">${escapeHtml(item.framework)} · ${formatCurrency(item.base_price)}</div>
                </div>
                <button type="button" class="btn btn-danger btn-sm" data-remove-cart="${item.product_id}">Remove</button>
            </div>`
            )
            .join('');
    }

    function openCartDrawer() {
        renderCart();
        if (!el.checkoutEmail.value && state.portalEmail) {
            el.checkoutEmail.value = state.portalEmail;
        }
        el.cartOverlay.hidden = false;
        el.cartDrawer.hidden = false;
    }

    function closeCartDrawer() {
        el.cartOverlay.hidden = true;
        el.cartDrawer.hidden = true;
    }

    async function handleCheckoutSubmit(event) {
        event.preventDefault();
        if (state.cart.length === 0) {
            showToast('Add at least one product to your cart first.', 'error');
            return;
        }

        const email = el.checkoutEmail.value.trim().toLowerCase();
        const paymentMethod = el.checkoutPayment.value;
        const status = el.checkoutStatus.value;

        const data = await apiCall('checkout', {
            method: 'POST',
            body: {
                email,
                payment_method: paymentMethod,
                status,
                items: state.cart.map((i) => ({ product_id: i.product_id })),
            },
        });

        if (!data.ok) {
            showToast(data.error || 'Checkout failed.', 'error');
            return;
        }

        state.cart = [];
        saveCart();
        renderCart();
        closeCartDrawer();
        state.portalEmail = email;
        showToast(data.message, 'success');
        switchTab('portal');
    }

    /* ==================== Customer Portal ==================== */
    async function loadPortal(email) {
        const targetEmail = (email || '').trim().toLowerCase();
        if (targetEmail) {
            state.portalEmail = targetEmail;
            el.portalEmailInput.value = targetEmail;
        }

        const data = await apiCall('portal', { params: { email: targetEmail } });
        if (!data.ok) {
            setPortalFeedback(data.error || 'Unable to load customer portal.', 'error');
            return;
        }

        renderQuickAccounts(data.customers || [], data.customer ? data.customer.email : targetEmail);

        if (!data.customer) {
            el.portalCustomerMeta.textContent = '';
            el.portalOrdersList.innerHTML = `<div class="empty-state">${escapeHtml(data.message || 'Select or search a customer account.')}</div>`;
            el.portalDownloadsList.innerHTML = '<div class="empty-state">No downloadable items to display.</div>';
            return;
        }

        el.portalCustomerMeta.textContent = data.customer.email;
        renderPortalOrders(data.orders || []);
        renderPortalDownloads(data.downloads || []);
    }

    function renderQuickAccounts(customers, activeEmail) {
        if (customers.length === 0) {
            el.quickAccounts.innerHTML = '';
            return;
        }
        const pills = customers
            .map((c) => {
                const active = c.email.toLowerCase() === String(activeEmail || '').toLowerCase() ? 'is-active' : '';
                return `<button type="button" class="pill ${active}" data-quick-email="${escapeHtml(c.email)}">${escapeHtml(c.email)}</button>`;
            })
            .join('');
        el.quickAccounts.innerHTML = `<span>Quick switch:</span> ${pills}`;
    }

    function statusBadge(status) {
        const cls =
            status === 'Completed'
                ? 'badge-completed'
                : status === 'Cancelled'
                  ? 'badge-cancelled'
                  : 'badge-pending';
        return `<span class="badge ${cls}">${escapeHtml(status)}</span>`;
    }

    function renderPortalOrders(orders) {
        if (orders.length === 0) {
            el.portalOrdersList.innerHTML = '<div class="empty-state">This customer has not placed any orders yet.</div>';
            return;
        }

        el.portalOrdersList.innerHTML = orders
            .map((order) => {
                const lines = (order.items || []).length
                    ? order.items
                          .map((item) => {
                              const lockedDifferent =
                                  Math.abs(Number(item.price_at_purchase) - Number(item.current_base_price)) > 0.001;
                              return `
                            <div class="order-line">
                                <span>${escapeHtml(item.product_title)}</span>
                                <span>
                                    <strong>${formatCurrency(item.price_at_purchase)}</strong>
                                    ${
                                        lockedDifferent
                                            ? `<span class="price-note">(Locked · catalog now ${formatCurrency(item.current_base_price)})</span>`
                                            : ''
                                    }
                                </span>
                            </div>`;
                          })
                          .join('')
                    : `<div class="muted-text">No line items attached to this order yet.</div>`;

                const actions =
                    order.status === 'Pending'
                        ? `
                        <div class="order-actions">
                            <button type="button" class="btn btn-success btn-sm" data-order-status="Completed" data-order-id="${order.order_id}">Complete Payment</button>
                            <button type="button" class="btn btn-danger btn-sm" data-order-status="Cancelled" data-order-id="${order.order_id}">Cancel Order</button>
                        </div>`
                        : '';

                return `
                    <div class="order-item-card">
                        <div class="row-between">
                            <div>
                                <strong>Order #${order.order_id}</strong>
                                <span class="mono muted-text"> · ${escapeHtml(order.payment_processor_id)}</span>
                            </div>
                            ${statusBadge(order.status)}
                        </div>
                        <div class="row-between" style="margin-top:6px;">
                            <span class="muted-text">${escapeHtml(order.created_at)}</span>
                            <strong>Total: ${formatCurrency(order.total_amount)}</strong>
                        </div>
                        <div class="order-lines">${lines}</div>
                        ${actions}
                    </div>
                `;
            })
            .join('');
    }

    function renderPortalDownloads(downloads) {
        if (downloads.length === 0) {
            el.portalDownloadsList.innerHTML =
                '<div class="empty-state">No purchased product assets found for this account yet.</div>';
            return;
        }

        el.portalDownloadsList.innerHTML = downloads
            .map((d) => {
                const hasValidToken = Boolean(d.secure_token && d.is_token_valid);
                const tokenSection = hasValidToken
                    ? `
                    <div class="token-box">
                        <div class="token-meta">
                            <span>Expires: <strong>${escapeHtml(d.expires_at)}</strong></span>
                            <span>Downloads: <strong>${d.download_count}</strong></span>
                        </div>
                        <div class="mono token-code">${escapeHtml(d.secure_token)}</div>
                        <div class="order-actions">
                            <button type="button" class="btn btn-primary btn-sm" data-download-token="${escapeHtml(d.secure_token)}">Download File</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-gen-token="${d.order_item_id}" data-asset-id="${d.asset_id}">New 24h Link</button>
                        </div>
                    </div>`
                    : `
                    <div class="order-actions">
                        <button type="button" class="btn btn-ghost btn-sm" data-gen-token="${d.order_item_id}" data-asset-id="${d.asset_id}">
                            Generate 24h Link
                        </button>
                    </div>`;

                return `
                    <div class="download-card">
                        <div class="row-between">
                            <div>
                                <strong>${escapeHtml(d.product_name)}</strong>
                                <div class="mono muted-text">${escapeHtml(d.file_name)} · ${escapeHtml(d.version)}</div>
                            </div>
                            <div style="text-align:right;">
                                <div>Order #${d.order_id}</div>
                                ${statusBadge(d.order_status)}
                            </div>
                        </div>
                        ${tokenSection}
                    </div>
                `;
            })
            .join('');
    }

    async function handleGenerateToken(orderItemId, assetId) {
        setPortalFeedback('');
        const data = await apiCall('generate_token', {
            method: 'POST',
            body: { order_item_id: orderItemId, asset_id: assetId },
        });

        if (!data.ok) {
            setPortalFeedback(data.error || 'Could not generate download token.', 'error');
            showToast(data.error || 'Token generation blocked.', 'error');
            return;
        }

        setPortalFeedback(data.message, 'success');
        showToast('24-hour download link generated.', 'success');
        loadPortal(state.portalEmail);
    }

    function handleDownloadFile(token) {
        if (state.mode === 'preview') {
            const res = window.DevVaultFallback.downloadByToken(token);
            if (!res.ok) {
                showToast(res.error, 'error');
                return;
            }
            showToast(res.message, 'success');
            loadPortal(state.portalEmail);
            return;
        }

        window.location.href = `api/download.php?token=${encodeURIComponent(token)}`;
        setTimeout(() => {
            if (state.activeTab === 'portal') {
                loadPortal(state.portalEmail);
            }
        }, 900);
    }

    /* ==================== Admin / Manage Store ==================== */
    async function loadAdminOverview() {
        const data = await apiCall('admin_overview');
        if (!data.ok) {
            showToast(data.error || 'Failed to load store analytics.', 'error');
            return;
        }
        renderAdminKpis(data.summary);
        renderAnalytics(data.analytics || []);
        renderAdminProducts(data.products || []);
        renderAdminOrders(data.orders || []);
        renderAdminCustomers(data.customers || []);
    }

    function renderAdminKpis(summary) {
        el.adminKpis.innerHTML = `
            <div class="kpi-card">
                <div class="kpi-label">Completed Revenue</div>
                <div class="kpi-value">${formatCurrency(summary.total_revenue)}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Completed Orders</div>
                <div class="kpi-value">${summary.completed_orders} / ${summary.total_orders}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Catalog Products</div>
                <div class="kpi-value">${summary.total_products}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">Registered Customers</div>
                <div class="kpi-value">${summary.total_customers}</div>
            </div>
        `;
    }

    function renderAnalytics(rows) {
        if (rows.length === 0) {
            el.analyticsContainer.innerHTML = '<div class="empty-state">No completed order sales recorded yet.</div>';
            return;
        }
        const maxRev = Math.max(...rows.map((r) => Number(r.total_revenue)), 1);
        el.analyticsContainer.innerHTML = `
            <div class="analytics-list">
                ${rows
                    .map((r) => {
                        const pct = Math.max(6, Math.round((Number(r.total_revenue) / maxRev) * 100));
                        return `
                        <div class="analytics-item">
                            <div class="row-between">
                                <strong>${escapeHtml(r.framework)}</strong>
                                <span class="muted-text">${r.total_units_sold} sold · <strong>${formatCurrency(r.total_revenue)}</strong></span>
                            </div>
                            <div class="analytics-bar-track">
                                <div class="analytics-bar-fill" style="width:${pct}%"></div>
                            </div>
                        </div>`;
                    })
                    .join('')}
            </div>
        `;
    }

    function renderAdminProducts(products) {
        if (products.length === 0) {
            el.adminProductsList.innerHTML = '<div class="empty-state">No products in catalog.</div>';
            return;
        }
        el.adminProductsList.innerHTML = products
            .map((p) => {
                const assetList = (p.assets || []).length
                    ? p.assets
                          .map((a) => `<span class="badge badge-framework">${escapeHtml(a.file_name)} (${escapeHtml(a.version)})</span>`)
                          .join(' ')
                    : '<span class="muted-text">No files attached</span>';

                return `
                    <div class="admin-product-row">
                        <div class="row-between">
                            <div>
                                <strong>#${p.product_id} · ${escapeHtml(p.title)}</strong>
                                <span class="badge badge-framework" style="margin-left:6px;">${escapeHtml(p.framework)}</span>
                            </div>
                            <strong>Current Base Price: ${formatCurrency(p.base_price)}</strong>
                        </div>

                        <div style="margin-top:8px; display:flex; gap:6px; flex-wrap:wrap;">${assetList}</div>

                        <div class="admin-product-controls">
                            <form class="price-form" data-price-form="${p.product_id}">
                                <label class="sr-only" for="price-${p.product_id}">New price</label>
                                <input id="price-${p.product_id}" type="number" step="0.01" min="0" class="input-control price-input" value="${Number(p.base_price).toFixed(2)}" required>
                                <button type="submit" class="btn btn-secondary btn-sm">Update Price</button>
                            </form>

                            <form class="asset-form" data-asset-form="${p.product_id}">
                                <label class="sr-only" for="asset-${p.product_id}">Asset file name</label>
                                <input id="asset-${p.product_id}" type="text" class="input-control asset-input" placeholder="e.g. docs_v2.pdf" required>
                                <label class="sr-only" for="ver-${p.product_id}">Version</label>
                                <input id="ver-${p.product_id}" type="text" class="input-control ver-input" value="v1.1" required>
                                <button type="submit" class="btn btn-ghost btn-sm">+ Attach File</button>
                            </form>
                        </div>
                    </div>
                `;
            })
            .join('');
    }

    function renderAdminOrders(orders) {
        if (orders.length === 0) {
            el.adminOrdersList.innerHTML = '<div class="empty-state">No orders placed yet.</div>';
            return;
        }
        el.adminOrdersList.innerHTML = orders
            .map((order) => {
                const itemsHtml = (order.items || []).length
                    ? order.items
                          .map((i) => {
                              const diff = Math.abs(Number(i.price_at_purchase) - Number(i.current_base_price)) > 0.001;
                              return `
                            <div class="order-line">
                                <span>${escapeHtml(i.product_title)}</span>
                                <span>
                                    Locked: <strong>${formatCurrency(i.price_at_purchase)}</strong>
                                    ${diff ? `<span class="price-note">(Catalog: ${formatCurrency(i.current_base_price)})</span>` : ''}
                                </span>
                            </div>`;
                          })
                          .join('')
                    : '<div class="muted-text">No line items recorded yet.</div>';

                const statusControls =
                    order.status === 'Pending'
                        ? `
                        <div class="order-actions">
                            <button type="button" class="btn btn-success btn-sm" data-admin-order-status="Completed" data-order-id="${order.order_id}">Mark Completed</button>
                            <button type="button" class="btn btn-danger btn-sm" data-admin-order-status="Cancelled" data-order-id="${order.order_id}">Cancel</button>
                        </div>`
                        : '';

                return `
                    <div class="order-item-card">
                        <div class="row-between">
                            <div>
                                <strong>Order #${order.order_id}</strong> · <span class="muted-text">${escapeHtml(order.email)}</span>
                            </div>
                            ${statusBadge(order.status)}
                        </div>
                        <div class="row-between" style="margin-top:4px;">
                            <span class="mono muted-text">${escapeHtml(order.payment_processor_id)}</span>
                            <strong>${formatCurrency(order.total_amount)}</strong>
                        </div>
                        <div class="order-lines">${itemsHtml}</div>
                        ${statusControls}
                    </div>
                `;
            })
            .join('');
    }

    function renderAdminCustomers(customers) {
        if (customers.length === 0) {
            el.adminCustomersList.innerHTML = '<div class="empty-state">No customers registered.</div>';
            return;
        }
        el.adminCustomersList.innerHTML = customers
            .map(
                (c) => `
            <div class="customer-row row-between">
                <div>
                    <strong>${escapeHtml(c.email)}</strong>
                    <div class="muted-text">Customer #${c.customer_id} · ${c.order_count} ${c.order_count === 1 ? 'order' : 'orders'}</div>
                </div>
                <button type="button" class="btn btn-danger btn-sm" data-delete-customer="${c.customer_id}">Delete</button>
            </div>`
            )
            .join('');
    }

    /* ==================== Event Listeners ==================== */
    function bindEvents() {
        el.navLinks.forEach((btn) => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
            btn.addEventListener('click', (event) => {
                event.preventDefault();
                switchTab(btn.dataset.jumpTab);
                window.scrollTo({ top: 0, behavior: 'instant' });
            });
        });

        document.getElementById('guideOpenCart').addEventListener('click', openCartDrawer);

        el.catalogSearch.addEventListener('input', (e) => {
            state.searchTerm = e.target.value;
            renderCatalogGrid();
        });

        el.frameworkFilters.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-framework]');
            if (!btn) return;
            state.selectedFramework = btn.dataset.framework;
            renderFrameworkFilters();
            renderCatalogGrid();
        });

        el.catalogGrid.addEventListener('click', (e) => {
            const addBtn = e.target.closest('[data-add-cart]');
            if (addBtn) {
                addToCart(Number(addBtn.dataset.addCart));
                return;
            }
            const viewBtn = e.target.closest('[data-view-files]');
            if (viewBtn) {
                openFilesModal(Number(viewBtn.dataset.viewFiles));
            }
        });

        el.closeFilesModal.addEventListener('click', closeFilesModal);
        el.closeFilesModalBtn.addEventListener('click', closeFilesModal);
        el.filesModal.addEventListener('click', (e) => {
            if (e.target === el.filesModal) closeFilesModal();
        });
        el.modalAddToCartBtn.addEventListener('click', () => {
            if (state.modalProductId !== null) {
                const pid = state.modalProductId;
                closeFilesModal();
                addToCart(pid);
            }
        });

        el.openCartBtn.addEventListener('click', openCartDrawer);
        el.closeCartBtn.addEventListener('click', closeCartDrawer);
        el.cartOverlay.addEventListener('click', closeCartDrawer);
        el.cartItems.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-remove-cart]');
            if (btn) removeFromCart(Number(btn.dataset.removeCart));
        });
        el.checkoutForm.addEventListener('submit', handleCheckoutSubmit);

        el.portalLookupForm.addEventListener('submit', (e) => {
            e.preventDefault();
            setPortalFeedback('');
            loadPortal(el.portalEmailInput.value);
        });

        el.quickAccounts.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-quick-email]');
            if (!btn) return;
            setPortalFeedback('');
            loadPortal(btn.dataset.quickEmail);
        });

        el.portalOrdersList.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-order-status]');
            if (!btn) return;
            const res = await apiCall('update_order_status', {
                method: 'POST',
                body: { order_id: Number(btn.dataset.orderId), status: btn.dataset.orderStatus },
            });
            showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
            if (res.ok) loadPortal(state.portalEmail);
        });

        el.portalDownloadsList.addEventListener('click', (e) => {
            const genBtn = e.target.closest('[data-gen-token]');
            if (genBtn) {
                handleGenerateToken(Number(genBtn.dataset.genToken), Number(genBtn.dataset.assetId));
                return;
            }
            const dlBtn = e.target.closest('[data-download-token]');
            if (dlBtn) {
                handleDownloadFile(dlBtn.dataset.downloadToken);
            }
        });

        el.addProductForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const res = await apiCall('add_product', {
                method: 'POST',
                body: {
                    title: document.getElementById('newProdTitle').value,
                    framework: document.getElementById('newProdFramework').value,
                    base_price: document.getElementById('newProdPrice').value,
                    asset_path: document.getElementById('newProdAsset').value,
                    asset_version: document.getElementById('newProdVersion').value,
                },
            });
            showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
            if (res.ok) {
                el.addProductForm.reset();
                document.getElementById('newProdVersion').value = 'v1.0';
                loadAdminOverview();
            }
        });

        el.adminProductsList.addEventListener('submit', async (e) => {
            e.preventDefault();
            const priceForm = e.target.closest('[data-price-form]');
            if (priceForm) {
                const pid = Number(priceForm.dataset.priceForm);
                const val = priceForm.querySelector('.price-input').value;
                const res = await apiCall('update_price', {
                    method: 'POST',
                    body: { product_id: pid, base_price: val },
                });
                showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
                if (res.ok) loadAdminOverview();
                return;
            }

            const assetForm = e.target.closest('[data-asset-form]');
            if (assetForm) {
                const pid = Number(assetForm.dataset.assetForm);
                const file = assetForm.querySelector('.asset-input').value;
                const ver = assetForm.querySelector('.ver-input').value;
                const res = await apiCall('add_asset', {
                    method: 'POST',
                    body: { product_id: pid, storage_url: file, version: ver },
                });
                showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
                if (res.ok) loadAdminOverview();
            }
        });

        el.adminOrdersList.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-admin-order-status]');
            if (!btn) return;
            const res = await apiCall('update_order_status', {
                method: 'POST',
                body: { order_id: Number(btn.dataset.orderId), status: btn.dataset.adminOrderStatus },
            });
            showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
            if (res.ok) loadAdminOverview();
        });

        el.addCustomerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const input = document.getElementById('newCustomerEmail');
            const res = await apiCall('add_customer', {
                method: 'POST',
                body: { email: input.value },
            });
            showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
            if (res.ok) {
                input.value = '';
                loadAdminOverview();
            }
        });

        el.adminCustomersList.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-delete-customer]');
            if (!btn) return;
            const res = await apiCall('delete_customer', {
                method: 'POST',
                body: { customer_id: Number(btn.dataset.deleteCustomer) },
            });
            showToast(res.ok ? res.message : res.error, res.ok ? 'success' : 'error');
            if (res.ok) loadAdminOverview();
        });

        el.resetPreviewBtn.addEventListener('click', () => {
            window.DevVaultFallback.reset();
            showToast('Preview data reset to original SQL seed.', 'success');
            switchTab(state.activeTab);
        });
    }

    async function init() {
        bindEvents();
        renderCart();
        await detectBackendMode();

        const hashTab = window.location.hash.replace('#', '');
        switchTab(hashTab);
        document.querySelector('.launch').disabled = false;
    }

    init();
})();

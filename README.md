# DevVault — Digital Storefront Management System

A full-stack **DBMS Lab** project pairing a Third Normal Form (3NF) MySQL 8 (`InnoDB`) database (`digital_storefront_db.sql`) with a responsive HTML5, CSS3, Vanilla JavaScript, and PHP 8 (PDO) web storefront.

## Project Team
- **Course:** Database Management Systems — Lab (CS-B, Batch 2025)
- **Instructor:** Sir Sharik
- **Institution:** Hyderabad Institute for Technology and Management Sciences (HITMS)
- **Members:** Muhammad Shariq (`25BSCS146`), Abdul Sami KK (`25BSCS114`), Neha Nadeem (`25BSCS142`)

## Key Capabilities
- **Locked Order Pricing:** Snapshots `price_at_purchase` at checkout so future catalog price updates never alter past receipts.
- **Multi-File Product Bundles:** Clean `1:N` relationship in `digital_assets` supporting multiple versioned files per product.
- **24-Hour Tokenized Downloads:** Stored procedure `sp_GenerateSecureDownloadToken` issues expiring MD5 tokens only for `Completed` orders and blocks `Pending`/`Cancelled` orders (`SQLSTATE 45000`).
- **Automatic Order Totals:** Trigger `trg_UpdateOrderTotal` recalculates `orders.total_amount` on line-item insertion inside ACID PDO transactions.
- **Protected Customer Records:** Foreign key `ON DELETE RESTRICT` blocks deleting customers with order history while allowing safe removal of unused accounts.
- **Framework Sales Analytics:** Live completed sales grouped by framework via `revenue_analytics_view`.

## Running Locally with XAMPP (Live MySQL Mode)
1. Start **Apache** and **MySQL** in XAMPP.
2. Import [`digital_storefront_db.sql`](digital_storefront_db.sql) into a database named `digital_storefront_db`.
3. Place this folder inside `C:\xampp\htdocs\digital_storefront` (or run `php -S 127.0.0.1:8080` from the project root).
4. Open `http://localhost/digital_storefront/` (or `http://127.0.0.1:8080`).

> **Note on GitHub Pages:** GitHub Pages hosts static HTML/CSS/JS only (no PHP/MySQL runtime). When opened on GitHub Pages, the frontend automatically runs in **Static Preview Mode** mirroring the exact SQL schema and constraints in `localStorage`. For full live MySQL verification, run via XAMPP.

See [`INSTRUCTOR_GUIDE.txt`](INSTRUCTOR_GUIDE.txt) for step-by-step testing instructions.

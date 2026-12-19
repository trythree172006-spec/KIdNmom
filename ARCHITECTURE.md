# Kids N Mom — Production Backend & Deployment Architecture

This document defines the production backend architecture for **Kids N Mom**, migrating the Phases 1–2 `localStorage` service layer (`src/services/*`) to a zero-framework **PHP 8.1+ / MySQL (InnoDB, utf8mb4)** REST API hosted on **WebSupporters Linux cPanel shared hosting**, with **Razorpay**, **Shiprocket**, and **SMTP email**.

> **UI Preservation Rule:** The React + TypeScript storefront and Admin Dashboard (`src/pages/*`, `src/components/*`, `src/types/store.ts`) stay intact. Only the internal implementation of `src/services/*` is switched from `localStorage` to `/api/v1/*` `fetch()` calls.

---

## 1. Frontend & Admin Data Inventory (from `src/types/store.ts`, `src/services/*`, `src/pages/admin/*`)

Every entity and operation currently used by the UI maps directly to backend endpoints:

| Domain | TypeScript Entities (`src/types/store.ts`) | Frontend / Admin Service Actions (`src/services/*`) |
| --- | --- | --- |
| **Settings & Theme** | `StoreSettings`, `ThemeColors`, `AnnouncementItem` | `getSettings`, `updateSettings` (Brand, logo/favicon upload, 5 CSS theme vars, GST/HSN, shipping rules, maintenance mode, SEO defaults, checkout payment method toggles, social links) |
| **Catalog** | `Category`, `Product`, `ProductColour`, `ProductVariant`, `SizeChartRow` | `getCategories`, `getCategoryBySlug`, `createCategory`, `updateCategory`, `deleteCategory`; `getProducts(filters)`, `getProductById`, `getProductBySlug`, `getRelatedProducts`, `createProduct`, `updateProduct`, `bulkSetProductsEnabled`, `duplicateProduct`, `deleteProduct`, `updateVariantStock` |
| **Reviews** | `ProductReview` | `addProductReview` (storefront submission -> `pending`), `updateProductReviewStatus` (`approved`/`rejected`), `deleteProductReview` |
| **Website Content** | `HeroBanner`, `HomeContent`, `CollectionTile`, `Testimonial`, `InstagramPost`, `FaqItem`, `PolicyPage` | `getBanners`, `createBanner`, `updateBanner`, `deleteBanner`, `saveBannersOrder`; `getHomeContent`, `updateHomeContent`; `getFaqs`, `saveFaqs`; `getPolicyPage`, `updatePolicyPage` |
| **Offers & Coupons** | `Coupon`, `TieredOfferRule`, `CouponValidationResult` | `getCoupons`, `createCoupon`, `updateCoupon`, `deleteCoupon`, `validateCoupon` (`percentage`, `fixed`, `bogo`, `tiered`, dates, limits, first-order check) |
| **Bag, Wishlist & History** | `CartItem`, `wishlist productId[]`, `recentlyViewed productId[]` | `getCart`, `saveCart`, `getWishlist`, `saveWishlist`, `getRecentlyViewed`, `addRecentlyViewed` |
| **Customers & Auth** | `CustomerProfile`, `AddressFields`, `CustomerSummary` | `getCurrentCustomer`, `loginCustomer`, `registerCustomer`, `logoutCustomer`, `saveCustomerAddress`, `deleteCustomerAddress`, `getRegisteredCustomers`, `getAllCustomerSummaries`, `toggleCustomerActive` |
| **Orders & Returns** | `Order`, `OrderItem`, `OrderTimelineStep`, `ReturnExchangeRequest` | `placeOrder`, `getOrders`, `getOrderByNumber`, `getOrdersByCustomer`, `trackOrder` (order# + mobile/email), `updateOrderStatus` (strict FSM + stock deduction/restoration), `submitReturnOrExchange`, `updateReturnRequestStatus` |
| **Payments** | `PaymentMethod`, `PaymentStatus`, `Order.refundDetails` | Razorpay server order creation, HMAC signature verification, webhook reconciliation, `issueRefund` |
| **Shipping (Shiprocket)** | `Order.tracking` (courier, AWB, pickup, label) | Courier serviceability, Shiprocket order creation, `assignCourierAndGenerateAwb`, `scheduleOrderPickup`, label URL retrieval, tracking webhook + cron sync |
| **Enquiries & Leads** | `ContactEnquiry`, `BackInStockRequest`, newsletter email | `submitContactEnquiry`, `getEnquiries`, `updateEnquiryStatus`; `subscribeNewsletter`; `subscribeBackInStock`, `getBackInStockRequests`, `updateBackInStockStatus` |
| **Admin RBAC, Analytics & Logs** | `AdminUser`, `AdminSession`, `AdminModuleKey` (14 modules), `ActivityLogEntry`, `DashboardMetrics` | `loginAdmin`, `logoutAdmin`, `getCurrentAdminUser`, `getAdminUsers`, `createAdminStaffUser`, `updateAdminUserPermissions`, `toggleAdminUserActive`, `getActivityLogs`, `logAdminActivity`, `getDashboardMetrics`, Reports aggregations, JSON backup/export |

---

## 2. Server Folder Layout (cPanel Shared Hosting)

All secrets, `.env`, raw database scripts, backups, and writable logs sit **outside `public_html`** (`~/kidsnmom-private/`) so Apache can never serve them. Only built frontend assets, the PHP API router, and sanitized media `uploads/` reside inside `~/public_html/`.

```text
/home/<cpanel_user>/
├── kidsnmom-private/                  # OUTSIDE public_html (never web-accessible)
│   ├── .env                           # DB, Razorpay, Shiprocket, SMTP, HMAC secrets (chmod 640)
│   ├── cache/                         # Cached Shiprocket token (chmod 750)
│   ├── backups/                       # Daily gzipped SQL backups (rotated 14–30 days)
│   └── logs/                          # php_errors.log, webhook.log, cron.log
│
└── public_html/                       # DocumentRoot for storefront domain
    ├── .htaccess                      # HTTPS, security headers, API rewrite, SPA fallback
    ├── index.html                     # Built Vite SPA entry (dist/)
    ├── robots.txt                     # Disallows /admin and /api/
    ├── assets/                        # Built Vite JS/CSS chunks (dist/assets/)
    │
    ├── uploads/                       # Public read-only media (NO PHP execution via .htaccess)
    │   ├── .htaccess                  # Disables PHP/CGI engine, directory listing, SVG execution
    │   ├── products/YYYY/MM/
    │   ├── categories/YYYY/MM/
    │   ├── banners/YYYY/MM/
    │   ├── size-charts/YYYY/MM/
    │   ├── branding/                  # Logo & favicon
    │   └── returns/YYYY/MM/           # Customer return defect photos (random UUID names)
    │
    └── api/
        ├── index.php                  # Front controller: CORS/cookies, CSRF, routing, error trap
        ├── lib/
        │   ├── Env.php                # Parses ~/kidsnmom-private/.env cleanly
        │   ├── Database.php           # PDO MySQL singleton (UTF8MB4, ATTR_EMULATE_PREPARES=false)
        │   ├── Response.php           # Standard JSON success/error envelope + HTTP codes
        │   ├── Auth.php               # Customer & Admin httpOnly DB sessions + permission guards
        │   ├── Csrf.php               # Session-bound CSRF token issue & verification
        │   ├── Validator.php          # Strict server-side input & FSM state validation
        │   ├── RateLimiter.php        # MySQL sliding-window IP/account throttle
        │   ├── Uploader.php           # finfo MIME check, GD re-encode, EXIF strip, UUID rename
        │   ├── PricingEngine.php      # Authoritative server-side cart/coupon/BOGO/tiered/shipping
        │   ├── RazorpayClient.php     # Native cURL Razorpay REST + HMAC-SHA256 verification
        │   ├── ShiprocketClient.php   # Native cURL Shiprocket token cache + AWB/label/return APIs
        │   ├── Mailer.php             # SMTP client (PHPMailer bundled locally in api/lib/vendor/)
        │   ├── ActivityLogger.php     # Writes immutable admin audit rows to activity_logs
        │   └── vendor/                # PHPMailer uploaded cleanly (no SSH/Composer needed on host)
        ├── routes/
        │   ├── health.php             # GET /api/v1/health (non-sensitive DB ping)
        │   ├── auth.php               # Customer register/login/OTP/logout/me/addresses
        │   ├── admin_auth.php         # Admin login/logout/me
        │   ├── catalog.php            # Storefront + Admin products, categories, variants, stock
        │   ├── content.php            # Banners, home_content, FAQs, policies, announcements
        │   ├── cart_wishlist.php      # Guest/customer persistent cart, wishlist, recently_viewed
        │   ├── offers.php             # Admin offer CRUD + storefront /offers/validate
        │   ├── orders.php             # Checkout order placement, tracking, status transitions
        │   ├── payments.php           # Razorpay order/verify + Admin payment list & refunds
        │   ├── shipping.php           # Serviceability, AWB, pickup, label, shipping rules
        │   ├── returns.php            # Customer return requests + Admin return workflow
        │   ├── reviews.php            # Product review submission & admin moderation
        │   ├── customers.php          # Admin customer list/detail & active toggle
        │   ├── enquiries.php          # Contact form, back-in-stock, newsletter, admin inbox
        │   ├── reports.php            # Dashboard metrics, 9 analytical reports, CSV export
        │   ├── settings.php           # Owner-only brand/tax/maintenance/staff RBAC/logs/backup
        │   ├── uploads.php            # Admin & return image upload endpoints
        │   ├── webhooks.php           # Unauthenticated signed Razorpay & Shiprocket webhooks
        │   └── sitemap.php            # Dynamic XML sitemap (/sitemap.xml)
        └── cron/                      # Guarded to CLI SAPI or CRON_SECRET token
            ├── send_notifications.php # Flushes queued transactional emails & alerts
            ├── sync_shiprocket.php    # Fallback tracking sync for active shipments
            ├── cleanup_sessions.php   # Purges expired sessions, OTPs, rate limits
            └── db_backup.php          # Daily compressed SQL backup to ~/kidsnmom-private/backups/
```

---

## 3. Request Flow

1. **Browser Requests Page (`/shop`, `/products/...`, `/admin/...`):**
   - Apache serves matching files directly if present (`assets/*`, `uploads/*`).
   - Otherwise `.htaccess` rewrites frontend paths to `/index.html` (React Router handles client routes).
2. **API Request (`/api/v1/...`):**
   - `.htaccess` forwards `/api/v1/(.*)` to `/api/index.php` preserving `Authorization` / headers.
   - `api/index.php` sets `Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store` on private routes.
   - Reads `~/kidsnmom-private/.env`, enforces CORS (same-origin in production; allowlisted dev origin in local testing with `Access-Control-Allow-Credentials: true`).
   - Loads active session (`knm_cust_sid` or `knm_admin_sid` + guest `knm_guest_token`).
   - For state-changing methods (`POST`, `PUT`, `PATCH`, `DELETE`), enforces **CSRF validation** (`X-CSRF-Token`) unless the route is an HMAC/token-signed external webhook (`/webhooks/razorpay`, `/webhooks/shiprocket`).
   - Dispatches route handler -> runs `Validator` -> opens MySQL PDO transaction where needed -> responds via `Response::json()`.
   - Unhandled exceptions are caught globally, logged with stack traces to `~/kidsnmom-private/logs/php_errors.log`, and return a safe `500` JSON error without leaking SQL or file paths.

---

## 4. Authentication, Sessions, RBAC & CSRF

### 4.1 Customer Auth (`users`, `customer_sessions`, `otp_tokens`)
- **Password Auth:** Passwords hashed with `password_hash($pw, PASSWORD_ARGON2ID)` (falling back to `PASSWORD_BCRYPT` if server PHP lacks Argon2id). Verified via `password_verify()`.
- **Email OTP Auth:** Generates a 6-digit CSPRNG OTP (`random_int(100000, 999999)`), stores `hash('sha256', $otp . $pepper)` with a 10-minute expiry and max 5 verification attempts, and emails it via SMTP.
- **Session Storage in MySQL:** Standard PHP file-based `/tmp` sessions on shared hosting can break or leak across hosts. Both Customer (`knm_cust_sid`) and Admin (`knm_admin_sid`) use **MySQL-backed session tokens**:
  - 32-byte `random_bytes()` raw token stored in an **`HttpOnly; Secure; SameSite=Lax; Path=/`** cookie; DB stores only `hash('sha256', $token)`.
  - Login regenerates the token (prevents session fixation).
  - Guest shopping persists via `knm_guest_token` cookie linked to `carts`, `wishlists`, and `recently_viewed`, automatically merged into the customer account upon login/registration.
- **Account Status Check:** Every request checks `users.active = 1`. Deactivating a customer immediately revokes their active `customer_sessions`.

### 4.2 Admin & Staff RBAC (`admins`, `admin_permissions`, `admin_sessions`)
- **14 Fixed Modules (`AdminModuleKey`):** `dashboard`, `products`, `categories`, `inventory`, `offers`, `orders`, `customers`, `payments`, `shipping`, `reviews`, `content`, `reports`, `enquiries`, `settings`.
- **Roles:**
  - `owner`: Full `'edit'` access across all 14 modules; cannot be locked out by staff edits.
  - `staff`: Explicitly assigned `'none' | 'view' | 'edit'` per module in `admin_permissions`. `settings` is strictly `owner`-only at API middleware level regardless of table rows.
- **Enforcement Middleware:**
  - `Auth::requireAdmin($moduleKey, 'view' | 'edit')` runs before any admin handler executes.
  - `GET` endpoints require `'view'` or `'edit'`. `POST`/`PUT`/`PATCH`/`DELETE` endpoints require `'edit'`.
  - Every mutating admin call records an `activity_logs` row via `ActivityLogger::log()` inside the same request lifecycle.

### 4.3 CSRF & Rate Limiting
- **CSRF:** Each session (`customer_sessions`, `admin_sessions`, and guest context) stores a 32-byte `csrf_token`. `GET /api/v1/auth/me` and `GET /api/v1/admin/auth/me` return the current `csrfToken` in JSON; the frontend API client sends it in `X-CSRF-Token`. State-changing requests fail with `403 CSRF_INVALID` unless `hash_equals()` succeeds.
- **Rate Limiting (`rate_limits`):**
  - Admin/customer login & OTP verify: max 5 failed attempts per 15 min per `(ip, email)`.
  - Contact enquiry, newsletter, back-in-stock, order tracking: max 10 requests per 10 min per IP.

---

## 5. API Conventions (`/api/v1`)

- **Versioning:** All endpoints mounted under `/api/v1/*`.
- **Standard Success Envelope:**
  ```json
  {
    "ok": true,
    "data": { ... },
    "meta": { "page": 1, "limit": 24, "total": 96 }
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "ok": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Selling price cannot exceed original price.",
      "fields": { "sellingPrice": "Must be <= originalPrice" }
    }
  }
  ```
- **Status Codes:** `200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (duplicate SKU/slug/coupon or invalid order FSM transition), `422 Unprocessable Entity` (validation), `429 Too Many Requests`, `500 Internal Server Error`.
- **Server-Side Integrity Rules:**
  - Frontend never dictates prices, discounts, shipping charges, or tax. `PricingEngine` recalculates subtotal, tiered/BOGO offers, coupon validity, and free-shipping threshold from DB tables inside a transaction.
  - Order transitions enforce the exact state graph from `orderService.ts`:
    `Pending -> Confirmed|Cancelled`, `Confirmed -> Processing|Packed|Cancelled`, `Processing -> Packed|Cancelled`, `Packed -> Shipped|Cancelled`, `Shipped -> Out for Delivery|Delivered`, `Out for Delivery -> Delivered`, `Delivered -> Returned|Refunded`, `Returned -> Refunded`.
  - Transitioning to `Cancelled` (or rejecting a `Pending`/`Confirmed` order where stock was held) atomically restores `product_variants.stock` and increments audit logs.
  - Guest order tracking (`/api/v1/orders/track`) requires BOTH exact `orderNumber` AND matching `mobile` or `email`, returning masked PII beyond delivery status timeline.

---

## 6. File Upload Rules (`api/lib/Uploader.php`)

1. **Allowed Uploaders:** Authenticated admin users with `'edit'` permission (`products`, `categories`, `content`, `settings`), plus authenticated/verified order owners attaching return defect photos (`<= 3` images per return).
2. **Size & Count Limits:** Max `5 MB` per file (`upload_max_filesize` / `post_max_size` checked cleanly); return uploads max 3 files.
3. **Strict Binary Validation:**
   - Reject client `Content-Type` header trust; inspect bytes using `finfo(FILEINFO_MIME_TYPE)` and `getimagesize()`.
   - Allow ONLY `image/jpeg`, `image/png`, `image/webp` (`image/x-icon` / PNG allowed strictly for favicon under `/uploads/branding/`).
   - **Block `.svg` uploads** from general product/return forms (SVG can embed `<script>` XSS).
4. **Re-Encoding & Sanitization:**
   - Re-encode every uploaded JPEG/PNG/WebP via PHP GD (`imagecreatefrom*` -> resize proportionally to max `1200px` width -> output fresh WebP/JPEG at quality `82`), automatically stripping EXIF/GPS metadata and neutralizing any trailing PHP polyglot payloads.
5. **Storage & `.htaccess` Hardening:**
   - Save using CSPRNG filenames (`bin2hex(random_bytes(16)).webp`) inside `uploads/<bucket>/YYYY/MM/` (`0755` dirs, `0644` files).
   - `public_html/uploads/.htaccess` disables PHP engine execution, CGI execution, and directory indexing.

---

## 7. Razorpay Payment Flow

Never trust client-side payment success redirects. Keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) live solely in `~/kidsnmom-private/.env`; only `RAZORPAY_KEY_ID` (public publishable ID) is returned to Checkout.

### Online Payment Flow (UPI / Card / Net Banking)
1. **Checkout Submit (`POST /api/v1/orders`):**
   - Validates stock (`SELECT ... FOR UPDATE` on `product_variants`), computes authoritative total via `PricingEngine`, verifies `paymentMethod` is enabled in `store_settings`.
   - Creates `orders` row (`status = 'Pending'`, `payment_status = 'Pending'`) and `order_items` snapshot.
   - For **COD**: deducts stock immediately, marks `payment_status = 'COD - Payable on Delivery'`, increments `coupon.used_count`, logs status history, queues confirmation email, returns order.
   - For **Online (UPI/Card/Net Banking)**: creates a **Razorpay Order** server-side (`POST https://api.razorpay.com/v1/orders` with `amount = total * 100` paise, `currency = 'INR'`, `receipt = order_number`, `payment_capture = 1`). Stores `razorpay_order_id` in `payments` (`status = 'created'`). Returns `{ order, razorpay: { keyId, razorpayOrderId, amountPaise, currency } }` to React.
2. **Checkout Callback Verification (`POST /api/v1/payments/razorpay/verify`):**
   - React sends `orderNumber`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` after Razorpay Checkout completes.
   - Backend computes `$expected = hash_hmac('sha256', "$razorpayOrderId|$razorpayPaymentId", RAZORPAY_KEY_SECRET)` and checks `hash_equals($expected, $signature)`.
   - Inside DB transaction: locks `orders` & `payments` rows -> checks idempotency (skip if already captured) -> decrements `product_variants.stock` (or flags oversold for admin refund if stock ran out during payment window) -> increments `coupon.used_count` -> marks `payments.status = 'captured'`, `orders.payment_status = 'Paid'`, `orders.status = 'Confirmed'` -> inserts `order_status_history` & queues confirmation email.
3. **Authoritative Webhook (`POST /api/v1/webhooks/razorpay`):**
   - Reads raw `php://input` body and verifies `X-Razorpay-Signature` header via `hash_hmac('sha256', $rawBody, RAZORPAY_WEBHOOK_SECRET)`.
   - Handles `payment.captured` (completes verification idempotently if browser disconnected after paying), `payment.failed` (updates payment to `failed` cleanly without deducting stock), and `refund.processed` (reconciles refund status).
   - Stores `webhook_event_id` (`X-Razorpay-Event-Id`) to prevent duplicate processing on retries.
4. **Admin Refunds (`POST /api/v1/admin/payments/{orderId}/refund`):**
   - Calls `POST https://api.razorpay.com/v1/payments/{razorpay_payment_id}/refund` with amount (paise) and notes; updates `payments`, `orders`, `returns`, and `activity_logs`.

---

## 8. Shiprocket Dispatch & Tracking Flow

Credentials (`SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_WEBHOOK_TOKEN`) stay in `~/kidsnmom-private/.env`.

1. **Token Management (`ShiprocketClient::getToken()`):**
   - Reads `~/kidsnmom-private/cache/shiprocket_token.json`. If missing or expiring within 12 hours, calls `POST https://apiv2.shiprocket.in/v1/external/auth/login` and caches `{ token, expiresAt }`.
2. **Serviceability Check (`GET /api/v1/shipping/serviceability?pinCode=...`):**
   - Optionally validates destination PIN code & COD availability via `/v1/external/courier/serviceability/` using warehouse `SHIPROCKET_PICKUP_PIN`.
3. **Dispatch Sequence (triggered by Admin on `/admin/orders`):**
   - **Step 1 — Create Order & Assign Courier/AWB (`POST /api/v1/admin/orders/{id}/awb`):**
     Calls `/v1/external/orders/create/adhoc` (sending SKU, dimensions/weight defaults, item GST, billing/shipping fields) -> stores `shiprocket_order_id` & `shiprocket_shipment_id` -> calls `/v1/external/courier/assign/awb` -> stores `awb_number` and `courier_name` in `shipments`.
   - **Step 2 — Generate Label (`POST /api/v1/admin/orders/{id}/label`):**
     Calls `/v1/external/courier/generate/label` -> stores `label_url` and `label_generated_at`.
   - **Step 3 — Schedule Pickup (`POST /api/v1/admin/orders/{id}/pickup`):**
     Calls `/v1/external/courier/generate/pickup` -> updates `pickup_status = 'Pickup Scheduled'` and `pickup_scheduled_at`.
4. **Live Status Webhook (`POST /api/v1/webhooks/shiprocket`):**
   - Validates `x-api-key` header matches `SHIPROCKET_WEBHOOK_TOKEN` using `hash_equals()`.
   - Looks up `shipments` by `awb_number` or `shiprocket_order_id`.
   - Maps Shiprocket status (`PICKED UP` / `IN TRANSIT` -> `Shipped`; `OUT FOR DELIVERY` -> `Out for Delivery`; `DELIVERED` -> `Delivered`; `RTO DELIVERED` -> `Returned`), appends `tracking_events_json` & `order_status_history`, updates `orders.status`, and queues email notification.
5. **Fallback Polling & Manual Override:**
   - `cron/sync_shiprocket.php` polls `/v1/external/courier/track/awb/{awb}` every 2 hours for active shipments in case a webhook was missed.
   - Admin UI retains manual status update controls for exceptions.
6. **Reverse Pickup for Returns:**
   - When admin clicks **Arrange Reverse Pickup** on an approved return, calls `/v1/external/orders/create/return` + assigns reverse AWB, saving `reverse_pickup_courier` & `reverse_pickup_awb` in `returns`.

---

## 9. Email & Notification Pipeline

- **Library:** Bundle **PHPMailer** source (`src/PHPMailer.php`, `src/SMTP.php`, `src/Exception.php`) directly under `api/lib/vendor/phpmailer/` before uploading via cPanel File Manager (zero SSH required).
- **Transport:** Authenticated SMTP (`SMTP_HOST`, `SMTP_PORT=587` TLS or `465` SSL, `SMTP_USER`, `SMTP_PASS`) using business domain email or a transactional relay (Brevo / ZeptoMail / Amazon SES SMTP) rather than `mail()`.
- **Queue (`notifications` table):**
  - Immediate events (`otp_login`, urgent `order_placed` alert) can attempt immediate send with 2s timeout, falling back to `'queued'` if SMTP stalls.
  - Batch/lifecycle emails (shipping status updates, refund receipts, back-in-stock alerts, admin enquiry alerts) enqueue to `notifications` and flush every 1–5 minutes via cron (`retry_count <= 5`).

---

## 10. Cron Jobs (cPanel)

| Schedule | Script | Purpose | Guard |
| --- | --- | --- | --- |
| `*/2 * * * *` | `send_notifications.php` | Send queued order, OTP, return, and back-in-stock emails | `PHP_SAPI === 'cli'` (or secret key if run via curl) |
| `0 */2 * * *` | `sync_shiprocket.php` | Poll tracking updates for `Shipped` / `Out for Delivery` orders | Same |
| `0 3 * * *` | `cleanup_sessions.php` | Delete expired `customer_sessions`, `admin_sessions`, `otp_tokens`, `rate_limits`, and `activity_logs` older than retention policy | Same |
| `0 2 * * *` | `db_backup.php` | Dump all tables to gzipped `.sql.gz` inside `~/kidsnmom-private/backups/`, retain last 14 days | Same |

---

## 11. SEO & Social Previews

1. **Client Meta:** `usePageMeta.ts` dynamically updates `<title>` and `<meta name="description">` from `store_settings` SEO defaults, category metadata, and product titles.
2. **Dynamic Sitemap (`/sitemap.xml`):** `.htaccess` rewrites `/sitemap.xml` to `api/routes/sitemap.php`, returning live XML URLs for `/`, `/shop`, enabled `/collections/:slug`, enabled `/products/:slug`, and policy/info pages.
3. **Static `robots.txt`:** Allows storefront pages and sitemap; disallows `/admin`, `/api/`, `/cart`, `/checkout`, `/account`.
4. **Crawler OpenGraph / Meta Fallback (`api/routes/seo_meta.php`, Optional Phase 5 Enhancement):** `.htaccess` can inspect social/search crawler user agents (`WhatsApp`, `facebookexternalhit`, `Twitterbot`, `LinkedInBot`) on `/products/:slug` and `/collections/:slug` to serve server-rendered `<meta property="og:*">` tags with product image, price, and description while human visitors receive the normal React SPA.

---

## 12. Backup & Recovery Plan

- **Automated Daily DB Backups:** `db_backup.php` exports schema + data via PHP PDO (safe even if `exec('mysqldump')` is disabled on WebSupporters shared hosting!) to `~/kidsnmom-private/backups/knm_db_YYYY-MM-DD.sql.gz`.
- **Media Backups (`uploads/`):** Weekly download or cPanel Full/JetBackup snapshot covering `~/public_html/uploads/` and `~/kidsnmom-private/.env`.
- **JSON Export Utility:** Retain Admin Settings' **Export Backup (JSON)** (backed by MySQL read-only export in production) for quick catalog/settings snapshots before major seasonal updates.
- **Restore Procedure:** Test restoring `.sql.gz` into a staging cPanel database (`*_staging`) monthly via phpMyAdmin.

---

## 13. Shared-Hosting Deployment Readiness Checklist

- [ ] Confirm PHP version `>= 8.1` with extensions: `pdo_mysql`, `curl`, `gd`, `fileinfo`, `mbstring`, `json`, `openssl`, `zlib`.
- [ ] Confirm MySQL version (`>= 8.0` or MariaDB `>= 10.4` for `utf8mb4_unicode_ci` & `CHECK` constraints).
- [ ] Verify `public_html/uploads/` disables PHP execution (upload a test harmless `probe.txt` vs blocked `.php` behavior check).
- [ ] Confirm `~/kidsnmom-private/.env` is outside `public_html`, unreadable over HTTP, and contains real production secrets.
- [ ] Verify AutoSSL HTTPS certificate covers `yourdomain.com` and `www.yourdomain.com`.
- [ ] Verify Razorpay Test Mode order -> payment -> signature verification -> webhook -> refund end-to-end before switching to Live Keys.
- [ ] Verify Shiprocket sandbox/test order -> AWB -> label PDF -> pickup -> tracking webhook before enabling live courier dispatches.
- [ ] Verify cPanel Cron email/backup jobs execute cleanly without path/permission errors.

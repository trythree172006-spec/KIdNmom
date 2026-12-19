# Kids N Mom — WebSupporters cPanel Deployment Guide (No SSH Required)

This runbook deploys the **React + TypeScript SPA**, **PHP 8.1+ API**, **MySQL database**, **Razorpay**, **Shiprocket**, and **Cron jobs** on **WebSupporters Linux Shared Hosting (cPanel)**.

---

## Step 1 — Pre-Flight Checks in cPanel

1. Log in to **cPanel**.
2. Open **Select PHP Version** (or **MultiPHP Manager**):
   - Set domain PHP version to **PHP 8.1** or **8.2**.
   - Ensure extensions are ticked: `pdo_mysql`, `curl`, `gd`, `fileinfo`, `mbstring`, `openssl`, `json`, `zlib`.
3. Open **Database Server** / **phpMyAdmin** sidebar and note the MySQL/MariaDB version (`MySQL 8.0+` or `MariaDB 10.4+` recommended).
4. Open **SSL/TLS Status** and run **AutoSSL** so `https://` is active before testing sessions or webhooks.

---

## Step 2 — Create MySQL Database & User

1. In cPanel -> **MySQL® Database Wizard**:
   - Create database, e.g. `cpaneluser_kidsnmom`.
   - Create database user, e.g. `cpaneluser_knmapi`, with a strong random password.
   - Assign **ALL PRIVILEGES** to the user on that database (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `INDEX`, `LOCK TABLES`).
2. Save the exact prefixed DB name, DB username, and DB password for `.env` in Step 4.

---

## Step 3 — Import Database Schema & Initial Owner Seed

1. Prepare `database/seed.sql` locally before upload:
   - Replace `__OWNER_EMAIL__` with the client/owner login email.
   - Generate a bcrypt/argon2id hash locally using PHP (e.g. `php -r "echo password_hash('StrongOwnerPass!', PASSWORD_DEFAULT);"` or a trusted offline PHP script) and replace `__OWNER_PASSWORD_HASH__`.
2. In cPanel -> **phpMyAdmin**:
   - Select `cpaneluser_kidsnmom` in the left tree.
   - Click **Import** -> upload `database/schema.sql` -> click **Go** -> confirm zero SQL errors.
   - Click **Import** -> upload your updated `database/seed.sql` -> click **Go**.
   - Verify `admins` has your single `owner` row and `admin_permissions` has 14 rows for that owner.

---

## Step 4 — Create Private Config & Directories Outside `public_html`

1. In cPanel -> **File Manager**, navigate to your home root `/home/<cpanel_user>/` (one level ABOVE `public_html`).
2. Create folder `kidsnmom-private/` (permissions `0750`) and inside it create:
   - `cache/` (`0750`)
   - `backups/` (`0750`)
   - `logs/` (`0750`)
3. Inside `/home/<cpanel_user>/kidsnmom-private/`, create a file named `.env` (permissions `0640`):

```ini
APP_ENV=production
APP_URL=https://yourdomain.com
APP_KEY=<generate-64-hex-char-random-secret>
OTP_PEPPER=<generate-64-hex-char-random-secret>
CRON_SECRET=<generate-64-hex-char-random-secret>

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=cpaneluser_kidsnmom
DB_USER=cpaneluser_knmapi
DB_PASS=<db-user-password>

SESSION_TTL_CUSTOMER_DAYS=14
SESSION_TTL_ADMIN_HOURS=12

RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=<razorpay-secret>
RAZORPAY_WEBHOOK_SECRET=<razorpay-webhook-secret>

SHIPROCKET_EMAIL=api@yourdomain.com
SHIPROCKET_PASSWORD=<shiprocket-api-user-password>
SHIPROCKET_PICKUP_LOCATION=Primary Warehouse
SHIPROCKET_PICKUP_PIN=400001
SHIPROCKET_WEBHOOK_TOKEN=<random-webhook-secret-token>

SMTP_HOST=mail.yourdomain.com
SMTP_PORT=465
SMTP_ENCRYPTION=ssl
SMTP_USER=orders@yourdomain.com
SMTP_PASS=<email-account-password>
SMTP_FROM_NAME=Kids N Mom
SMTP_FROM_EMAIL=orders@yourdomain.com
ADMIN_ALERT_EMAIL=owner@yourdomain.com
```

> Never put `.env`, `config/.env`, or SQL dumps inside `public_html/`. Always create `/home/<cpanel_user>/kidsnmom-private/.env` directly on the server.

---

## Step 5 — Upload PHP API & Configure `uploads/`

1. Locally zip the `api/` folder (including `api/lib/vendor/phpmailer/`) into `api.zip`. **Exclude `config/` and any local `config/.env` from all deployment archives.**
2. In cPanel **File Manager** -> open `/home/<cpanel_user>/public_html/`:
   - Upload `api.zip` and click **Extract** so `/public_html/api/index.php` exists.
   - Delete `api.zip` after extracting.
3. Inside `/public_html/`, create `uploads/` (`0755`) and subdirectories:
   `products/`, `categories/`, `banners/`, `size-charts/`, `branding/`, `returns/`.
4. Create `/public_html/uploads/.htaccess` (`0644`):

```apache
Options -Indexes

# Block PHP and script execution inside uploads/
<FilesMatch "\.(php|php[0-9]|phtml|phar|pl|py|cgi|sh|exe|svg|html|htm)$">
  Require all denied
</FilesMatch>

<IfModule mod_php.c>
  php_flag engine off
</IfModule>
```

---

## Step 6 — Build & Upload Frontend (`dist/`)

1. On your local workstation, run:
   - `npm ci` (or `npm install`)
   - `npm run build` (with `VITE_API_BASE_URL=/api/v1` configured in `.env.production` once frontend services are wired in the implementation phase).
2. Compress the **contents** of `dist/` (`index.html`, `assets/`, `robots.txt`, etc.) into `frontend-dist.zip`.
3. In cPanel **File Manager** -> `/public_html/`:
   - Back up any old landing page files first, then upload and extract `frontend-dist.zip` directly into `/public_html/`.
   - Confirm `/public_html/index.html` and `/public_html/assets/` exist, then delete `frontend-dist.zip`.

---

## Step 7 — Configure Root `/public_html/.htaccess`

Create or edit `/public_html/.htaccess` (`0644`):

```apache
Options -Indexes
RewriteEngine On

# 1. Force HTTPS
RewriteCond %{HTTPS} !=on
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

# 2. Block hidden dotfiles (.env, .git, etc.) except .well-known for AutoSSL
RewriteRule "(^|/)\.(?!well-known/)" - [F,L]

# 2b. Block /config directory if ever uploaded
RewriteRule ^config(/|$) - [F,L]

# 3. Pass Authorization header cleanly to PHP
RewriteCond %{HTTP:Authorization} .
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

# 4. Dynamic XML Sitemap
RewriteRule ^sitemap\.xml$ api/routes/sitemap.php [L,QSA]

# 5. Route /api/v1/* to PHP front controller
RewriteRule ^api/v1(?:/(.*))?$ api/index.php [L,QSA]

# 6. Serve real static files & directories directly (assets, uploads, robots.txt)
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]

# 7. React SPA fallback for all storefront & /admin/* routes
RewriteRule ^ index.html [L]

# Security Headers
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "geolocation=(), microphone=(), camera=()"
</IfModule>
```

---

## Step 8 — Configure Webhooks (Razorpay & Shiprocket)

1. **Razorpay Dashboard -> Settings -> Webhooks:**
   - URL: `https://yourdomain.com/api/v1/webhooks/razorpay`
   - Secret: exact `RAZORPAY_WEBHOOK_SECRET` from `.env`
   - Active Events: `payment.captured`, `payment.failed`, `refund.processed`
2. **Shiprocket Panel -> Settings -> API -> Webhooks:**
   - URL: `https://yourdomain.com/api/v1/webhooks/shiprocket`
   - Security Token header (`x-api-key`): exact `SHIPROCKET_WEBHOOK_TOKEN` from `.env`

---

## Step 9 — Configure cPanel Cron Jobs

In cPanel -> **Cron Jobs**, add these 4 jobs (verify PHP binary path shown on WebSupporters cPanel Cron page, commonly `/usr/local/bin/php` or `/opt/cpanel/ea-php81/root/usr/bin/php`):

1. **Email Notification Queue (every 2 minutes):**
   `*/2 * * * * /usr/local/bin/php -q /home/<cpanel_user>/public_html/api/cron/send_notifications.php >> /home/<cpanel_user>/kidsnmom-private/logs/cron.log 2>&1`
2. **Shiprocket Fallback Sync (every 2 hours):**
   `0 */2 * * * /usr/local/bin/php -q /home/<cpanel_user>/public_html/api/cron/sync_shiprocket.php >> /home/<cpanel_user>/kidsnmom-private/logs/cron.log 2>&1`
3. **Daily Database Backup (02:00 AM server time):**
   `0 2 * * * /usr/local/bin/php -q /home/<cpanel_user>/public_html/api/cron/db_backup.php >> /home/<cpanel_user>/kidsnmom-private/logs/cron.log 2>&1`
4. **Session & OTP Cleanup (03:00 AM server time):**
   `0 3 * * * /usr/local/bin/php -q /home/<cpanel_user>/public_html/api/cron/cleanup_sessions.php >> /home/<cpanel_user>/kidsnmom-private/logs/cron.log 2>&1`

---

## Step 10 — Post-Deployment Smoke Verification

1. Visit `https://yourdomain.com/api/v1/health` -> verify JSON `{"ok":true,...}`.
2. Visit `https://yourdomain.com/uploads/` -> verify directory listing returns `403 Forbidden`.
3. Visit `https://yourdomain.com/sitemap.xml` -> verify XML loads cleanly.
4. Visit `/admin/login` -> sign in as Owner -> immediately configure brand settings, upload real logo/products, and verify changes appear on `/` and `/shop` in an incognito browser window.
5. Run one full Razorpay **Test Mode** order -> payment -> Shiprocket AWB/label -> order status email -> refund before switching `.env` to `rzp_live_*` keys.

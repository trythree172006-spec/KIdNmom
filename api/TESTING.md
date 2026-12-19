# PHP API Testing Guide (`api/v1`)

Verify the PHP core, authentication, session cookies, CSRF protection, rate limiting, and admin RBAC middleware against a real PHP 8.1+ & MySQL instance.

---

## 1. Local Setup

### `.env` Loading Order (`api/lib/Env.php`)
1. `KNM_ENV_PATH` environment variable, if set.
2. `~/kidsnmom-private/.env` (production location outside `public_html`).
3. `config/.env` inside the project, **allowed ONLY when running locally** (`APP_ENV=local`, `HTTP_HOST`/`SERVER_NAME` is `localhost` / `127.0.0.1` / `::1`, or CLI SAPI).

> **Production Security Rule:** On any non-local host, `Env.php` refuses to load `config/.env` from inside the web root and returns HTTP `500` JSON instead. Keep `config/.env` gitignored and excluded from production archives; use `config/.env.example` as the committed template only. `config/.htaccess` (`Require all denied`) and `api/index.php` block HTTP access to `config/` and `.env*` files.

### Quick Start
1. Create a MySQL database (e.g., `kidsnmom_local`) and import `database/schema.sql`.
2. Copy `config/.env.example` to `config/.env` (or `../kidsnmom-private/.env`) and fill in your local DB settings and random secrets.
3. Create the first Owner account using the install script:
   ```bash
   php database/install.php --email="owner@kidsnmom.local" --name="Store Owner" --password="OwnerPass123"
   ```
4. Start PHP's built-in server from the project root (`api/index.php` acts as router and blocks `/config` and dotfiles):
   ```bash
   php -S 127.0.0.1:8080 api/index.php
   ```
5. Start the React dev server (`npm run dev`, which proxies `/api` -> `http://127.0.0.1:8080`).

---

## 2. `curl` Verification Scenarios

Assume `BASE="http://127.0.0.1:8080/api/v1"`. Store cookies cleanly in temp files during tests (`-c` / `-b`).

### A. Health Check
```bash
curl -s "$BASE/health"
```
Expected (no secrets/paths/hosts exposed): `{"ok":true,"data":{"env_loaded":true,"env_source":"local-project","db_connected":true,"php_version":"8.2","extensions":{"pdo_mysql":true,"gd":true,"fileinfo":true,...}}}`

### B. Customer Auth Flow (CSRF + Register + Me + Profile + Password Change)
```bash
# 1. Fetch pre-auth CSRF token & cookie
CSRF=$(curl -s -c /tmp/cust.cookies "$BASE/auth/csrf" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.csrfToken)")

# 2. Attempt register WITHOUT CSRF header -> must return 403 CSRF_INVALID
curl -i -s -X POST "$BASE/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"name":"Asha","email":"asha@example.com","mobile":"9876543210","password":"Password123"}'

# 3. Register WITH CSRF header -> returns 201 + sets HttpOnly knm_cust_sid cookie
curl -s -c /tmp/cust.cookies -b /tmp/cust.cookies -X POST "$BASE/auth/register" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"name":"Asha Rao","email":"asha@example.com","mobile":"9876543210","password":"Password123"}'

# 4. Get current session + authenticated CSRF token
CUST_CSRF=$(curl -s -b /tmp/cust.cookies "$BASE/auth/me" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.csrfToken)")

# 5. Update profile
curl -s -b /tmp/cust.cookies -X PATCH "$BASE/auth/profile" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CUST_CSRF" \
  -d '{"name":"Asha R","mobile":"9876543211"}'

# 6. Change password
curl -s -b /tmp/cust.cookies -X POST "$BASE/auth/change-password" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CUST_CSRF" \
  -d '{"currentPassword":"Password123","newPassword":"NewPassword123"}'

# 7. Logout
curl -s -c /tmp/cust.cookies -b /tmp/cust.cookies -X POST "$BASE/auth/logout" \
  -H "X-CSRF-Token: $CUST_CSRF"
```

### C. Forgot & Reset Password Flow
```bash
CSRF=$(curl -s -c /tmp/reset.cookies "$BASE/auth/csrf" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.csrfToken)")

# Request reset token (in development without SMTP, token is logged in kidsnmom-private/logs/php_errors.log)
curl -s -b /tmp/reset.cookies -X POST "$BASE/auth/forgot-password" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"email":"asha@example.com"}'

# Reset password using token from email/log
curl -s -b /tmp/reset.cookies -X POST "$BASE/auth/reset-password" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $CSRF" \
  -d '{"email":"asha@example.com","token":"<PASTE_TOKEN_FROM_LOG>","newPassword":"ResetPass999"}'
```

### D. Rate Limiting & Deactivated Account Blocking
```bash
# 6 rapid invalid logins -> 6th attempt returns HTTP 429 RATE_LIMITED + Retry-After header
for i in 1 2 3 4 5 6; do
  curl -s -o /dev/null -w "Attempt $i -> %{http_code}\n" -b /tmp/reset.cookies -X POST "$BASE/auth/login" \
    -H "Content-Type: application/json" -H "X-CSRF-Token: $CSRF" \
    -d '{"emailOrMobile":"asha@example.com","password":"WrongPassword1"}'
done

# Deactivate user in MySQL: UPDATE users SET active = 0 WHERE email = 'asha@example.com';
# Valid credentials now return HTTP 403 ACCOUNT_DISABLED.
```

### E. Admin Login & Per-Module RBAC Middleware
```bash
ADM_CSRF=$(curl -s -c /tmp/adm.cookies "$BASE/auth/csrf" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(d.data.csrfToken)")

# 1. Owner Login
curl -s -c /tmp/adm.cookies -b /tmp/adm.cookies -X POST "$BASE/admin/auth/login" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: $ADM_CSRF" \
  -d '{"email":"owner@kidsnmom.local","password":"OwnerPass123"}'

# 2. Verify Owner can access Settings activity logs & RBAC probe
curl -s -b /tmp/adm.cookies "$BASE/admin/activity-logs?limit=10"
curl -s -b /tmp/adm.cookies "$BASE/admin/rbac/settings?level=edit"

# 3. Verify unauthenticated call returns 401 ADMIN_UNAUTHORIZED
curl -i -s "$BASE/admin/rbac/orders?level=view"

# 4. With a Staff user inserted with `orders='view'`, `offers='none'`, `settings='edit'`:
#    - GET /admin/rbac/orders?level=view -> 200 OK
#    - GET /admin/rbac/orders?level=edit -> 403 FORBIDDEN (view-only)
#    - GET /admin/rbac/offers?level=view -> 403 FORBIDDEN (none)
#    - GET /admin/rbac/settings?level=view -> 403 FORBIDDEN (owner-only enforced in middleware)
#    - Setting admins.active = 0 revokes session -> 401/403 blocked immediately
```

### F. Sample Catalog Import + Public & Admin Catalog Endpoints
```bash
# 1. Import 5 categories + 25 products into MySQL
php database/import_sample_catalog.php

# 2. Public categories & filtered/sorted/paginated products
curl -s "$BASE/categories"
curl -s "$BASE/products?categorySlug=maternity-wear&sortBy=price-asc&page=1&limit=12"
curl -s "$BASE/products/aurelia-nursing-midi-dress"
curl -s "$BASE/products/aurelia-nursing-midi-dress/related?limit=4"
curl -s "$BASE/products/aurelia-nursing-midi-dress/reviews"

# 3. Admin create product validation check (sellingPrice > originalPrice -> HTTP 422)
curl -i -s -b /tmp/adm.cookies -X POST "$BASE/admin/products" \
  -H "Content-Type: application/json" -H "X-CSRF-Token: $ADM_CSRF" \
  -d '{"name":"Bad Price","slug":"bad-price","sku":"KNM-BAD-1","categoryId":"cat-maternity","originalPrice":999,"sellingPrice":1499,"colours":[{"name":"Beige","hex":"#B39180","images":["/uploads/test.webp"]}],"variants":[{"sku":"KNM-BAD-1-BEI-M","size":"M","colour":"Beige","stock":5}]}'

# 4. Admin variant stock update & negative stock check (stock=-1 -> HTTP 422)
curl -s -b /tmp/adm.cookies -X PATCH "$BASE/admin/inventory/variant" \
  -H "Content-Type: application/json" -H "X-CSRF-Token: $ADM_CSRF" \
  -d '{"productId":"prod-01","variantSku":"KNM-MAT-001-ROS-M","stock":12}'

# 5. CSV exports
curl -s -b /tmp/adm.cookies "$BASE/admin/products/export.csv" | head -n 5
curl -s -b /tmp/adm.cookies "$BASE/admin/inventory/export.csv" | head -n 5

# 6. Secure Image Upload (jpg/png/webp only; non-image/SVG rejected with 422)
curl -s -b /tmp/adm.cookies -X POST "$BASE/admin/upload" \
  -H "X-CSRF-Token: $ADM_CSRF" \
  -F "bucket=products" \
  -F "file=@./sample-photo.jpg"
```

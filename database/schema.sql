-- Kids N Mom E-Commerce Production Database Schema
-- Target: MySQL 8.0+ / MariaDB 10.4+ (InnoDB, utf8mb4_unicode_ci)
-- Aligned with frontend/admin entities in src/types/store.ts

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================================================
-- 1. CUSTOMERS, SESSIONS, OTP & ADDRESSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id         CHAR(36) NOT NULL,
  name              VARCHAR(120) NOT NULL,
  email             VARCHAR(190) NOT NULL,
  mobile            VARCHAR(20) NOT NULL,
  password_hash     VARCHAR(255) NULL,
  active            TINYINT(1) NOT NULL DEFAULT 1,
  email_verified_at DATETIME NULL,
  last_login_at     DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_public_id (public_id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_mobile (mobile),
  KEY idx_users_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_sessions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  csrf_token  CHAR(64) NOT NULL,
  ip_address  VARCHAR(45) NULL,
  user_agent  VARCHAR(255) NULL,
  expires_at  DATETIME NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cs_token_hash (token_hash),
  KEY idx_cs_user_expires (user_id, expires_at),
  CONSTRAINT fk_cs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email       VARCHAR(190) NOT NULL,
  otp_hash    CHAR(64) NOT NULL,
  purpose     ENUM('login', 'verify_email', 'reset_password') NOT NULL DEFAULT 'login',
  attempts    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at  DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_otp_email_purpose (email, purpose, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS addresses (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id         CHAR(36) NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  label             VARCHAR(40) NULL,
  full_name         VARCHAR(120) NOT NULL,
  mobile            VARCHAR(20) NOT NULL,
  house_flat        VARCHAR(160) NOT NULL,
  street_area       VARCHAR(200) NOT NULL,
  landmark          VARCHAR(160) NOT NULL DEFAULT '',
  city              VARCHAR(100) NOT NULL,
  district          VARCHAR(100) NOT NULL DEFAULT '',
  state             VARCHAR(100) NOT NULL,
  pin_code          VARCHAR(12) NOT NULL,
  country           VARCHAR(80) NOT NULL DEFAULT 'India',
  formatted_address VARCHAR(600) NOT NULL,
  is_default        TINYINT(1) NOT NULL DEFAULT 0,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_addr_public_id (public_id),
  KEY idx_addr_user_default (user_id, is_default),
  CONSTRAINT fk_addr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. ADMINS, ROLES, PERMISSIONS & AUDIT LOGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS roles (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug        VARCHAR(40) NOT NULL,
  name        VARCHAR(80) NOT NULL,
  description VARCHAR(255) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admins (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  role_id       BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('owner', 'staff') NOT NULL DEFAULT 'staff',
  active        TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admins_public_id (public_id),
  UNIQUE KEY uq_admins_email (email),
  KEY idx_admins_role_active (role, active),
  CONSTRAINT fk_admins_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_permissions (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id         BIGINT UNSIGNED NOT NULL,
  module_key       ENUM(
                     'dashboard', 'products', 'categories', 'inventory',
                     'offers', 'orders', 'customers', 'payments',
                     'shipping', 'reviews', 'content', 'reports',
                     'enquiries', 'settings'
                   ) NOT NULL,
  permission_level ENUM('none', 'view', 'edit') NOT NULL DEFAULT 'none',
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admin_mod (admin_id, module_key),
  CONSTRAINT fk_ap_admin FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_sessions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_id    BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  csrf_token  CHAR(64) NOT NULL,
  ip_address  VARCHAR(45) NULL,
  user_agent  VARCHAR(255) NULL,
  expires_at  DATETIME NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_as_token_hash (token_hash),
  KEY idx_as_admin_expires (admin_id, expires_at),
  CONSTRAINT fk_as_admin FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id    CHAR(36) NOT NULL,
  admin_id     BIGINT UNSIGNED NULL,
  user_name    VARCHAR(120) NOT NULL,
  user_role    ENUM('owner', 'staff') NOT NULL,
  module_key   ENUM(
                 'dashboard', 'products', 'categories', 'inventory',
                 'offers', 'orders', 'customers', 'payments',
                 'shipping', 'reviews', 'content', 'reports',
                 'enquiries', 'settings'
               ) NOT NULL,
  action       VARCHAR(100) NOT NULL,
  item_changed VARCHAR(220) NOT NULL,
  details      TEXT NULL,
  ip_address   VARCHAR(45) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_al_public_id (public_id),
  KEY idx_al_created (created_at),
  KEY idx_al_module_created (module_key, created_at),
  KEY idx_al_admin_created (admin_id, created_at),
  CONSTRAINT fk_al_admin FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. SECTIONS, CATEGORIES (COLLECTIONS), PRODUCTS, IMAGES & VARIANTS (SIZE x COLOUR)
-- ============================================================================

CREATE TABLE IF NOT EXISTS sections (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  name          VARCHAR(120) NOT NULL,
  slug          VARCHAR(140) NOT NULL,
  description   TEXT NOT NULL,
  image         VARCHAR(500) NOT NULL DEFAULT '',
  banner        VARCHAR(500) NOT NULL DEFAULT '',
  display_order INT NOT NULL DEFAULT 0,
  enabled       TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sec_public_id (public_id),
  UNIQUE KEY uq_sec_slug (slug),
  KEY idx_sec_enabled_order (enabled, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  section_id    BIGINT UNSIGNED NULL,
  name          VARCHAR(120) NOT NULL,
  slug          VARCHAR(140) NOT NULL,
  tagline       VARCHAR(255) NOT NULL DEFAULT '',
  description   TEXT NOT NULL,
  tile_image    VARCHAR(500) NOT NULL DEFAULT '',
  banner_image  VARCHAR(500) NOT NULL DEFAULT '',
  display_order INT NOT NULL DEFAULT 0,
  enabled       TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cat_public_id (public_id),
  UNIQUE KEY uq_cat_slug (slug),
  KEY idx_cat_enabled_order (enabled, display_order),
  KEY idx_cat_section_order (section_id, enabled, display_order),
  CONSTRAINT fk_cat_section FOREIGN KEY (section_id) REFERENCES sections (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subcategories (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id   BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(120) NOT NULL,
  slug          VARCHAR(140) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_subcat_cat_name (category_id, name),
  KEY idx_subcat_order (category_id, display_order),
  CONSTRAINT fk_subcat_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id          CHAR(36) NOT NULL,
  slug               VARCHAR(160) NOT NULL,
  sku                VARCHAR(80) NOT NULL,
  product_code       VARCHAR(40) NULL,
  name               VARCHAR(180) NOT NULL,
  short_tagline      VARCHAR(255) NOT NULL DEFAULT '',
  description        TEXT NOT NULL,
  category_id        BIGINT UNSIGNED NOT NULL,
  subcategory        VARCHAR(120) NOT NULL DEFAULT '',
  original_price     DECIMAL(10,2) NOT NULL,
  selling_price      DECIMAL(10,2) NOT NULL,
  discount_percent   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  fabric             VARCHAR(180) NOT NULL DEFAULT '',
  fit_type           VARCHAR(120) NOT NULL DEFAULT '',
  care_instructions  TEXT NOT NULL,
  specifications_json JSON NULL,
  size_chart_json    JSON NULL,
  size_chart_image   VARCHAR(500) NULL,
  size_labels_json   JSON NULL,
  rating_avg         DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  review_count       INT UNSIGNED NOT NULL DEFAULT 0,
  popularity_score   INT UNSIGNED NOT NULL DEFAULT 0,
  is_new_arrival     TINYINT(1) NOT NULL DEFAULT 0,
  is_best_seller     TINYINT(1) NOT NULL DEFAULT 0,
  is_featured        TINYINT(1) NOT NULL DEFAULT 0,
  is_trending        TINYINT(1) NOT NULL DEFAULT 0,
  enabled            TINYINT(1) NOT NULL DEFAULT 1,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_prod_public_id (public_id),
  UNIQUE KEY uq_prod_slug (slug),
  UNIQUE KEY uq_prod_sku (sku),
  KEY idx_prod_code (product_code),
  KEY idx_prod_cat_enabled (category_id, enabled),
  KEY idx_prod_flags (enabled, is_new_arrival, is_best_seller, is_featured, is_trending),
  KEY idx_prod_price (selling_price),
  KEY idx_prod_popularity (popularity_score),
  FULLTEXT KEY ft_prod_search (name, short_tagline, description, sku, fabric),
  CONSTRAINT fk_prod_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT chk_prod_prices CHECK (original_price >= 0 AND selling_price >= 0 AND selling_price <= original_price),
  CONSTRAINT chk_prod_discount CHECK (discount_percent <= 99)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_colours (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id    BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(80) NOT NULL,
  hex           CHAR(7) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pc_prod_name (product_id, name),
  KEY idx_pc_order (product_id, display_order),
  CONSTRAINT fk_pc_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_images (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id    BIGINT UNSIGNED NOT NULL,
  colour_name   VARCHAR(80) NOT NULL,
  image_url     VARCHAR(500) NOT NULL,
  alt_text      VARCHAR(220) NOT NULL DEFAULT '',
  display_order INT NOT NULL DEFAULT 0,
  is_primary    TINYINT(1) NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pi_prod_colour_order (product_id, colour_name, display_order),
  CONSTRAINT fk_pi_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_variants (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id  BIGINT UNSIGNED NOT NULL,
  sku         VARCHAR(100) NOT NULL,
  size        ENUM('XS', 'S', 'M', 'L', 'XL', 'XXL') NOT NULL,
  colour      VARCHAR(80) NOT NULL,
  stock       INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pv_sku (sku),
  UNIQUE KEY uq_pv_prod_size_colour (product_id, size, colour),
  KEY idx_pv_stock (product_id, stock),
  KEY idx_pv_size_colour (size, colour),
  CONSTRAINT fk_pv_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT chk_pv_stock CHECK (stock >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. CARTS, WISHLISTS & RECENTLY VIEWED
-- ============================================================================

CREATE TABLE IF NOT EXISTS carts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  coupon_code VARCHAR(40) NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_carts_user (user_id),
  UNIQUE KEY uq_carts_guest (guest_token),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cart_items (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cart_id     BIGINT UNSIGNED NOT NULL,
  product_id  BIGINT UNSIGNED NOT NULL,
  variant_id  BIGINT UNSIGNED NOT NULL,
  quantity    INT UNSIGNED NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ci_cart_variant (cart_id, variant_id),
  KEY idx_ci_product (product_id),
  CONSTRAINT fk_ci_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
  CONSTRAINT chk_ci_qty CHECK (quantity >= 1 AND quantity <= 50)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wishlists (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  product_id  BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_wl_user_prod (user_id, product_id),
  UNIQUE KEY uq_wl_guest_prod (guest_token, product_id),
  CONSTRAINT fk_wl_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_wl_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recently_viewed (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NULL,
  guest_token CHAR(64) NULL,
  product_id  BIGINT UNSIGNED NOT NULL,
  viewed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rv_user_prod (user_id, product_id),
  UNIQUE KEY uq_rv_guest_prod (guest_token, product_id),
  KEY idx_rv_viewed_at (viewed_at),
  CONSTRAINT fk_rv_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_rv_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. OFFERS, COUPONS, TIERED & BOGO RULES
-- ============================================================================

CREATE TABLE IF NOT EXISTS coupons (
  id                        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id                 CHAR(36) NOT NULL,
  code                      VARCHAR(40) NOT NULL,
  title                     VARCHAR(160) NOT NULL,
  description               VARCHAR(400) NOT NULL DEFAULT '',
  offer_type                ENUM('percentage', 'fixed', 'bogo', 'tiered') NOT NULL,
  value                     DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  min_order_value           DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  max_discount              DECIMAL(10,2) NULL,
  usage_limit               INT UNSIGNED NOT NULL DEFAULT 1000,
  used_count                INT UNSIGNED NOT NULL DEFAULT 0,
  start_date                DATETIME NOT NULL,
  expiry_date               DATETIME NOT NULL,
  first_order_only          TINYINT(1) NOT NULL DEFAULT 0,
  show_on_product_page      TINYINT(1) NOT NULL DEFAULT 0,
  show_in_announcement_bar  TINYINT(1) NOT NULL DEFAULT 0,
  enabled                   TINYINT(1) NOT NULL DEFAULT 1,
  created_at                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_coupons_public_id (public_id),
  UNIQUE KEY uq_coupons_code (code),
  KEY idx_coupons_active_dates (enabled, start_date, expiry_date),
  CONSTRAINT chk_coupon_dates CHECK (expiry_date >= start_date),
  CONSTRAINT chk_coupon_pct CHECK (offer_type <> 'percentage' OR (value >= 1 AND value <= 100))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_tiered_rules (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  coupon_id        BIGINT UNSIGNED NOT NULL,
  min_qty          INT UNSIGNED NOT NULL,
  discount_percent DECIMAL(5,2) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ctr_coupon_qty (coupon_id, min_qty),
  CONSTRAINT fk_ctr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE,
  CONSTRAINT chk_ctr_pct CHECK (discount_percent > 0 AND discount_percent <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_target_categories (
  coupon_id   BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (coupon_id, category_id),
  CONSTRAINT fk_ctc_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE,
  CONSTRAINT fk_ctc_cat FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_target_products (
  coupon_id  BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (coupon_id, product_id),
  CONSTRAINT fk_ctp_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE,
  CONSTRAINT fk_ctp_prod FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. ORDERS, ITEMS, STATUS HISTORY, PAYMENTS, SHIPMENTS & RETURNS
-- ============================================================================

CREATE TABLE IF NOT EXISTS orders (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id              CHAR(36) NOT NULL,
  order_number           VARCHAR(40) NOT NULL,
  user_id                BIGINT UNSIGNED NULL,
  customer_name          VARCHAR(120) NOT NULL,
  customer_mobile        VARCHAR(20) NOT NULL,
  customer_email         VARCHAR(190) NOT NULL,
  ship_full_name         VARCHAR(120) NOT NULL,
  ship_mobile            VARCHAR(20) NOT NULL,
  ship_house_flat        VARCHAR(160) NOT NULL,
  ship_street_area       VARCHAR(200) NOT NULL,
  ship_landmark          VARCHAR(160) NOT NULL DEFAULT '',
  ship_city              VARCHAR(100) NOT NULL,
  ship_district          VARCHAR(100) NOT NULL DEFAULT '',
  ship_state             VARCHAR(100) NOT NULL,
  ship_pin_code          VARCHAR(12) NOT NULL,
  ship_country           VARCHAR(80) NOT NULL DEFAULT 'India',
  ship_formatted         VARCHAR(600) NOT NULL,
  subtotal               DECIMAL(10,2) NOT NULL,
  discount_amount        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  coupon_code            VARCHAR(40) NULL,
  automatic_offer_code   VARCHAR(40) NULL,
  shipping_charge        DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  tax_amount             DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total_amount           DECIMAL(10,2) NOT NULL,
  payment_method         ENUM('UPI', 'Card', 'Net Banking', 'COD') NOT NULL,
  payment_status         ENUM(
                           'Pending',
                           'Paid',
                           'COD - Payable on Delivery',
                           'Failed',
                           'Refunded',
                           'Partially Refunded'
                         ) NOT NULL DEFAULT 'Pending',
  status                 ENUM(
                           'Pending',
                           'Confirmed',
                           'Processing',
                           'Packed',
                           'Shipped',
                           'Out for Delivery',
                           'Delivered',
                           'Cancelled',
                           'Returned',
                           'Refunded'
                         ) NOT NULL DEFAULT 'Pending',
  cancellation_reason    VARCHAR(500) NULL,
  rejection_reason       VARCHAR(500) NULL,
  stock_deducted         TINYINT(1) NOT NULL DEFAULT 0,
  created_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_public_id (public_id),
  UNIQUE KEY uq_orders_number (order_number),
  KEY idx_orders_user (user_id, created_at),
  KEY idx_orders_status_created (status, created_at),
  KEY idx_orders_paystatus (payment_status, payment_method),
  KEY idx_orders_track (order_number, customer_mobile, customer_email),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_orders_totals CHECK (subtotal >= 0 AND discount_amount >= 0 AND shipping_charge >= 0 AND total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id       BIGINT UNSIGNED NOT NULL,
  product_id     BIGINT UNSIGNED NULL,
  variant_id     BIGINT UNSIGNED NULL,
  variant_sku    VARCHAR(100) NOT NULL,
  product_name   VARCHAR(180) NOT NULL,
  image_url      VARCHAR(500) NOT NULL DEFAULT '',
  size           ENUM('XS', 'S', 'M', 'L', 'XL', 'XXL') NOT NULL,
  colour         VARCHAR(80) NOT NULL,
  unit_price     DECIMAL(10,2) NOT NULL,
  original_price DECIMAL(10,2) NOT NULL,
  quantity       INT UNSIGNED NOT NULL,
  line_total     DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_oi_order (order_id),
  KEY idx_oi_product (product_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_oi_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE SET NULL,
  CONSTRAINT fk_oi_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL,
  CONSTRAINT chk_oi_qty CHECK (quantity >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_status_history (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id            BIGINT UNSIGNED NOT NULL,
  status              VARCHAR(40) NOT NULL,
  title               VARCHAR(160) NOT NULL,
  description         VARCHAR(500) NOT NULL DEFAULT '',
  changed_by_admin_id BIGINT UNSIGNED NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_osh_order_created (order_id, created_at),
  CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_osh_admin FOREIGN KEY (changed_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  coupon_id       BIGINT UNSIGNED NOT NULL,
  order_id        BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NULL,
  customer_email  VARCHAR(190) NOT NULL,
  discount_amount DECIMAL(10,2) NOT NULL,
  redeemed_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cr_coupon_order (coupon_id, order_id),
  KEY idx_cr_email (customer_email),
  CONSTRAINT fk_cr_coupon FOREIGN KEY (coupon_id) REFERENCES coupons (id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT fk_cr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id           CHAR(36) NOT NULL,
  order_id            BIGINT UNSIGNED NOT NULL,
  gateway             ENUM('razorpay', 'cod', 'manual') NOT NULL,
  razorpay_order_id   VARCHAR(80) NULL,
  razorpay_payment_id VARCHAR(80) NULL,
  razorpay_signature  VARCHAR(128) NULL,
  method              ENUM('UPI', 'Card', 'Net Banking', 'COD') NOT NULL,
  amount              DECIMAL(10,2) NOT NULL,
  currency            CHAR(3) NOT NULL DEFAULT 'INR',
  status              ENUM('created', 'authorized', 'captured', 'failed', 'refunded', 'cod_pending', 'cod_collected') NOT NULL DEFAULT 'created',
  refund_id           VARCHAR(80) NULL,
  refund_amount       DECIMAL(10,2) NULL,
  refund_reason       VARCHAR(400) NULL,
  refunded_at         DATETIME NULL,
  webhook_event_id    VARCHAR(100) NULL,
  raw_payload_json    JSON NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pay_public_id (public_id),
  UNIQUE KEY uq_pay_rzp_order (razorpay_order_id),
  UNIQUE KEY uq_pay_rzp_payment (razorpay_payment_id),
  UNIQUE KEY uq_pay_webhook_event (webhook_event_id),
  KEY idx_pay_order (order_id, status),
  CONSTRAINT fk_pay_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shipments (
  id                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id               CHAR(36) NOT NULL,
  order_id                BIGINT UNSIGNED NOT NULL,
  shiprocket_order_id     VARCHAR(80) NULL,
  shiprocket_shipment_id  VARCHAR(80) NULL,
  courier_company_id      VARCHAR(40) NULL,
  courier_name            VARCHAR(140) NOT NULL DEFAULT '',
  awb_number              VARCHAR(80) NOT NULL DEFAULT '',
  label_url               VARCHAR(500) NULL,
  pickup_status           VARCHAR(80) NOT NULL DEFAULT 'Pending Dispatch',
  pickup_scheduled_at     DATETIME NULL,
  label_generated_at      DATETIME NULL,
  estimated_delivery      VARCHAR(120) NOT NULL DEFAULT '',
  current_tracking_status VARCHAR(120) NOT NULL DEFAULT '',
  tracking_events_json    JSON NULL,
  created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ship_public_id (public_id),
  UNIQUE KEY uq_ship_order (order_id),
  KEY idx_ship_awb (awb_number),
  KEY idx_ship_sr_order (shiprocket_order_id),
  CONSTRAINT fk_ship_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS returns (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id              CHAR(36) NOT NULL,
  order_id               BIGINT UNSIGNED NOT NULL,
  request_type           ENUM('Return', 'Size Exchange', 'Product Exchange') NOT NULL,
  reason                 VARCHAR(300) NOT NULL,
  customer_notes         TEXT NULL,
  photos_json            JSON NULL,
  status                 ENUM('Requested', 'Approved', 'Rejected', 'Pickup Scheduled', 'Received', 'Refunded', 'Exchanged') NOT NULL DEFAULT 'Requested',
  admin_note             VARCHAR(500) NULL,
  reverse_pickup_courier VARCHAR(120) NULL,
  reverse_pickup_awb     VARCHAR(80) NULL,
  refund_amount          DECIMAL(10,2) NULL,
  requested_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ret_public_id (public_id),
  KEY idx_ret_order_status (order_id, status),
  CONSTRAINT fk_ret_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS return_status_history (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  return_id           BIGINT UNSIGNED NOT NULL,
  status              VARCHAR(40) NOT NULL,
  note                VARCHAR(500) NULL,
  changed_by_admin_id BIGINT UNSIGNED NULL,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_rsh_return (return_id, created_at),
  CONSTRAINT fk_rsh_return FOREIGN KEY (return_id) REFERENCES returns (id) ON DELETE CASCADE,
  CONSTRAINT fk_rsh_admin FOREIGN KEY (changed_by_admin_id) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. REVIEWS, ENQUIRIES, BACK-IN-STOCK & NEWSLETTER
-- ============================================================================

CREATE TABLE IF NOT EXISTS reviews (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id         CHAR(36) NOT NULL,
  product_id        BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NULL,
  author_name       VARCHAR(120) NOT NULL,
  rating            TINYINT UNSIGNED NOT NULL,
  title             VARCHAR(180) NOT NULL,
  comment           TEXT NOT NULL,
  verified_purchase TINYINT(1) NOT NULL DEFAULT 0,
  status            ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rev_public_id (public_id),
  KEY idx_rev_prod_status (product_id, status, created_at),
  CONSTRAINT fk_rev_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_rev_rating CHECK (rating >= 1 AND rating <= 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enquiries (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  mobile        VARCHAR(20) NOT NULL DEFAULT '',
  subject       VARCHAR(200) NOT NULL,
  message       TEXT NOT NULL,
  status        ENUM('New', 'Replied', 'Closed') NOT NULL DEFAULT 'New',
  internal_note TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_enq_public_id (public_id),
  KEY idx_enq_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS back_in_stock_requests (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  product_id    BIGINT UNSIGNED NOT NULL,
  variant_id    BIGINT UNSIGNED NULL,
  product_name  VARCHAR(180) NOT NULL,
  size          ENUM('XS', 'S', 'M', 'L', 'XL', 'XXL') NOT NULL,
  colour        VARCHAR(80) NOT NULL,
  contact_value VARCHAR(190) NOT NULL,
  status        ENUM('New', 'Replied', 'Closed') NOT NULL DEFAULT 'New',
  internal_note VARCHAR(500) NULL,
  notified_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bis_public_id (public_id),
  KEY idx_bis_prod_status (product_id, status),
  CONSTRAINT fk_bis_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_bis_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email         VARCHAR(190) NOT NULL,
  active        TINYINT(1) NOT NULL DEFAULT 1,
  subscribed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nl_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. WEBSITE CONTENT (BANNERS, PAGES, FAQs), SETTINGS, NOTIFICATIONS & SECURITY
-- ============================================================================

CREATE TABLE IF NOT EXISTS banners (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  eyebrow       VARCHAR(160) NOT NULL DEFAULT '',
  heading       VARCHAR(220) NOT NULL,
  offer_text    VARCHAR(255) NOT NULL DEFAULT '',
  cta_text      VARCHAR(60) NOT NULL DEFAULT 'Shop Now',
  cta_link      VARCHAR(255) NOT NULL DEFAULT '/shop',
  image_url     VARCHAR(500) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  enabled       TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ban_public_id (public_id),
  KEY idx_ban_enabled_order (enabled, display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS home_content (
  id                       TINYINT UNSIGNED NOT NULL DEFAULT 1,
  brand_intro_heading      VARCHAR(220) NOT NULL DEFAULT '',
  brand_intro_text         TEXT NOT NULL,
  new_arrivals_heading     VARCHAR(160) NOT NULL DEFAULT 'New Arrivals',
  new_arrivals_subheading  VARCHAR(255) NOT NULL DEFAULT '',
  best_sellers_heading     VARCHAR(160) NOT NULL DEFAULT 'Best Sellers',
  best_sellers_subheading  VARCHAR(255) NOT NULL DEFAULT '',
  twinning_heading         VARCHAR(160) NOT NULL DEFAULT 'Mom & Me Twinning',
  twinning_subheading      VARCHAR(255) NOT NULL DEFAULT '',
  lifestyle_strip_image    VARCHAR(500) NOT NULL DEFAULT '',
  lifestyle_strip_heading  VARCHAR(220) NOT NULL DEFAULT '',
  lifestyle_strip_subtext  VARCHAR(300) NOT NULL DEFAULT '',
  collection_tiles_json    JSON NULL,
  testimonials_json        JSON NULL,
  instagram_posts_json     JSON NULL,
  updated_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pages (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug          VARCHAR(100) NOT NULL,
  title         VARCHAR(180) NOT NULL,
  sections_json JSON NOT NULL,
  last_updated  DATE NOT NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pages_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faqs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id     CHAR(36) NOT NULL,
  category      VARCHAR(80) NOT NULL,
  question      VARCHAR(300) NOT NULL,
  answer        TEXT NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_faqs_public_id (public_id),
  KEY idx_faqs_order (display_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  id                       TINYINT UNSIGNED NOT NULL DEFAULT 1,
  brand_name               VARCHAR(140) NOT NULL DEFAULT 'Kids N Mom',
  tagline                  VARCHAR(255) NOT NULL DEFAULT '',
  logo_text                VARCHAR(140) NOT NULL DEFAULT 'Kids N Mom',
  logo_url                 VARCHAR(500) NULL,
  favicon_url              VARCHAR(500) NULL,
  description              TEXT NOT NULL,
  contact_phone            VARCHAR(30) NOT NULL DEFAULT '',
  whatsapp_number          VARCHAR(30) NOT NULL DEFAULT '',
  contact_email            VARCHAR(190) NOT NULL DEFAULT '',
  address                  VARCHAR(400) NOT NULL DEFAULT '',
  gstin                    VARCHAR(40) NOT NULL DEFAULT '',
  gst_rate_percent         DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  hsn_code                 VARCHAR(30) NOT NULL DEFAULT '',
  currency_symbol          VARCHAR(10) NOT NULL DEFAULT '₹',
  shipping_charge          DECIMAL(10,2) NOT NULL DEFAULT 79.00,
  free_shipping_threshold  DECIMAL(10,2) NOT NULL DEFAULT 1499.00,
  estimated_delivery_text  VARCHAR(160) NOT NULL DEFAULT '',
  serviceable_locations    TEXT NULL,
  shipping_rules           TEXT NULL,
  return_window_days       INT UNSIGNED NOT NULL DEFAULT 7,
  cod_enabled              TINYINT(1) NOT NULL DEFAULT 1,
  online_payments_enabled  TINYINT(1) NOT NULL DEFAULT 1,
  payment_methods_json     JSON NULL,
  store_available          TINYINT(1) NOT NULL DEFAULT 1,
  maintenance_mode         TINYINT(1) NOT NULL DEFAULT 0,
  maintenance_message      VARCHAR(400) NULL,
  seo_title                VARCHAR(200) NULL,
  seo_description          VARCHAR(400) NULL,
  social_links_json        JSON NULL,
  footer_note              VARCHAR(300) NULL,
  announcements_json       JSON NULL,
  theme_colors_json           JSON NULL,
  low_stock_message_threshold INT UNSIGNED NOT NULL DEFAULT 10,
  free_shipping_label         VARCHAR(160) NOT NULL DEFAULT 'All India Free Shipping',
  tax_note                    VARCHAR(160) NOT NULL DEFAULT 'Taxes included.',
  intro_enabled               TINYINT(1) NOT NULL DEFAULT 1,
  updated_at                  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  channel          ENUM('email', 'whatsapp', 'dashboard') NOT NULL DEFAULT 'email',
  event_type       VARCHAR(80) NOT NULL,
  recipient        VARCHAR(190) NOT NULL,
  subject          VARCHAR(255) NOT NULL DEFAULT '',
  body_text        TEXT NOT NULL,
  body_html        MEDIUMTEXT NULL,
  related_order_id BIGINT UNSIGNED NULL,
  status           ENUM('queued', 'processing', 'sent', 'failed') NOT NULL DEFAULT 'queued',
  attempts         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  last_error       VARCHAR(500) NULL,
  scheduled_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at          DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_status_sched (status, scheduled_at),
  KEY idx_notif_order (related_order_id),
  CONSTRAINT fk_notif_order FOREIGN KEY (related_order_id) REFERENCES orders (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key   VARCHAR(120) NOT NULL,
  hits         INT UNSIGNED NOT NULL DEFAULT 1,
  window_start DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (bucket_key),
  KEY idx_rl_window (window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DEFAULT SECTIONS & COLLECTIONS (idempotent for fresh installs)
-- ============================================================================

INSERT IGNORE INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
VALUES
  ('sec-newborn-baby-clothes', 'Newborn Baby Clothes', 'newborn-baby-clothes', 'Cloud-soft organic muslin rompers, jhablas, and gentle essentials for newborns and infants.', '/placeholders/tiles/tile-baby.svg', '/placeholders/banners/cat-baby.svg', 1, 1),
  ('sec-kids-clothing', 'Kids'' Clothing (Boys & Girls)', 'kids-clothing', 'Play-ready cotton dresses, linen shirts, co-ords, and breathable festive wear for boys and girls.', '/placeholders/tiles/tile-girls.svg', '/placeholders/banners/cat-girls.svg', 2, 1),
  ('sec-maternity-wear', 'Maternity Wear (Pregnancy Clothing)', 'maternity-wear', 'Breathable, nursing-friendly silhouettes crafted for every trimester and postpartum comfort.', '/placeholders/tiles/tile-maternity.svg', '/placeholders/banners/cat-maternity.svg', 3, 1),
  ('sec-ladies-clothing', 'Ladies'' Clothing (Women''s Wear)', 'ladies-clothing', 'Effortless everyday silhouettes, lounge coordinates, and coordinated Mom & Me styles.', '/placeholders/tiles/tile-twinning.svg', '/placeholders/banners/cat-twinning.svg', 4, 1);

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT 'cat-all-newborn-baby-clothes', s.id, 'All Newborn Baby Clothes', 'all-newborn-baby-clothes', 'Every newborn essential in one collection', 'All products in Newborn Baby Clothes.', '/placeholders/tiles/tile-baby.svg', '/placeholders/banners/cat-baby.svg', 0, 1
FROM sections s WHERE s.slug = 'newborn-baby-clothes';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT 'cat-all-kids-clothing', s.id, 'All Kids'' Clothing', 'all-kids-clothing', 'Every kids style for boys and girls', 'All products in Kids'' Clothing (Boys & Girls).', '/placeholders/tiles/tile-girls.svg', '/placeholders/banners/cat-girls.svg', 0, 1
FROM sections s WHERE s.slug = 'kids-clothing';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT 'cat-all-maternity-wear', s.id, 'All Maternity Wear', 'all-maternity-wear', 'Every pregnancy and nursing silhouette', 'All products in Maternity Wear (Pregnancy Clothing).', '/placeholders/tiles/tile-maternity.svg', '/placeholders/banners/cat-maternity.svg', 0, 1
FROM sections s WHERE s.slug = 'maternity-wear';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT 'cat-all-ladies-clothing', s.id, 'All Ladies'' Clothing', 'all-ladies-clothing', 'Every women''s wear style in one collection', 'All products in Ladies'' Clothing (Women''s Wear).', '/placeholders/tiles/tile-twinning.svg', '/placeholders/banners/cat-twinning.svg', 0, 1
FROM sections s WHERE s.slug = 'ladies-clothing';

SET FOREIGN_KEY_CHECKS = 1;

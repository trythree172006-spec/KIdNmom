-- Kids N Mom Migration 002: Sections > Collections > Products + Product Code + Storefront Settings
-- Target: MySQL 8.0+ / MariaDB 10.4+ (InnoDB, utf8mb4_unicode_ci)
-- Safe to run once after database/schema.sql (and after or before sample catalog import).

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Create sections table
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

-- 2. Link categories (Collections) to sections (nullable FK, ON DELETE RESTRICT)
ALTER TABLE categories
  ADD COLUMN section_id BIGINT UNSIGNED NULL AFTER public_id,
  ADD KEY idx_cat_section_order (section_id, enabled, display_order),
  ADD CONSTRAINT fk_cat_section FOREIGN KEY (section_id) REFERENCES sections (id) ON DELETE RESTRICT;

-- 3. Add optional product_code on products
ALTER TABLE products
  ADD COLUMN product_code VARCHAR(40) NULL AFTER sku,
  ADD KEY idx_prod_code (product_code);

-- 4. Add storefront settings keys
ALTER TABLE settings
  ADD COLUMN low_stock_message_threshold INT UNSIGNED NOT NULL DEFAULT 10,
  ADD COLUMN free_shipping_label VARCHAR(160) NOT NULL DEFAULT 'All India Free Shipping',
  ADD COLUMN tax_note VARCHAR(160) NOT NULL DEFAULT 'Taxes included.';

-- 5. Seed the 4 sections in exact required order
INSERT INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
VALUES
  (
    'sec-newborn-baby-clothes',
    'Newborn Baby Clothes',
    'newborn-baby-clothes',
    'Cloud-soft organic muslin rompers, jhablas, and gentle essentials for newborns and infants.',
    '/placeholders/tiles/tile-baby.svg',
    '/placeholders/banners/cat-baby.svg',
    1,
    1
  ),
  (
    'sec-maternity-wear',
    'Maternity Wear',
    'maternity-wear',
    'Breathable, nursing-friendly silhouettes crafted for every trimester and postpartum comfort.',
    '/placeholders/tiles/tile-maternity.svg',
    '/placeholders/banners/cat-maternity.svg',
    2,
    1
  ),
  (
    'sec-kids-clothing',
    'Kids'' Clothing',
    'kids-clothing',
    'Play-ready cotton dresses, linen shirts, co-ords, and breathable festive wear for kids.',
    '/placeholders/tiles/tile-girls.svg',
    '/placeholders/banners/cat-girls.svg',
    3,
    1
  ),
  (
    'sec-ladies-clothing',
    'Ladies'' Clothing',
    'ladies-clothing',
    'Effortless everyday silhouettes, lounge coordinates, and coordinated Mom & Me styles.',
    '/placeholders/tiles/tile-twinning.svg',
    '/placeholders/banners/cat-twinning.svg',
    4,
    1
  )
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  display_order = VALUES(display_order),
  enabled = VALUES(enabled);

-- 6. Backfill existing sample collections into the 4 sections
UPDATE categories c
  INNER JOIN sections s ON s.slug = 'newborn-baby-clothes'
SET c.section_id = s.id, c.display_order = 1
WHERE c.slug = 'baby-toddler' AND c.section_id IS NULL;

UPDATE categories c
  INNER JOIN sections s ON s.slug = 'maternity-wear'
SET c.section_id = s.id, c.display_order = 1
WHERE c.slug = 'maternity-wear' AND c.section_id IS NULL;

UPDATE categories c
  INNER JOIN sections s ON s.slug = 'kids-clothing'
SET c.section_id = s.id, c.display_order = 1
WHERE c.slug = 'girls' AND c.section_id IS NULL;

UPDATE categories c
  INNER JOIN sections s ON s.slug = 'kids-clothing'
SET c.section_id = s.id, c.display_order = 2
WHERE c.slug = 'boys' AND c.section_id IS NULL;

UPDATE categories c
  INNER JOIN sections s ON s.slug = 'ladies-clothing'
SET c.section_id = s.id, c.display_order = 1
WHERE c.slug = 'mom-and-me' AND c.section_id IS NULL;

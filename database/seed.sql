-- Kids N Mom Production Initial Seed Data
-- Run AFTER database/schema.sql in phpMyAdmin.
-- IMPORTANT: Replace __OWNER_EMAIL__ and __OWNER_PASSWORD_HASH__ BEFORE importing!
-- Generate a secure Argon2id/Bcrypt hash locally with PHP:
--   php -r "echo password_hash('YourStrongPassphraseHere', PASSWORD_DEFAULT) . PHP_EOL;"
-- Or set it via a temporary one-time installer step that deletes itself immediately after.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Core Admin Roles
INSERT INTO roles (slug, name, description)
VALUES
  ('owner', 'Store Owner', 'Full unrestricted access across all 14 admin modules, staff RBAC, and settings.'),
  ('staff', 'Store Staff', 'Role-based module access configured by the Store Owner in Settings.')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

-- 2. Initial Owner Account Placeholder
-- DO NOT leave placeholder values unchanged in production.
INSERT INTO admins (public_id, role_id, name, email, password_hash, role, active)
SELECT
  UUID(),
  r.id,
  'Store Owner',
  '__OWNER_EMAIL__',
  '__OWNER_PASSWORD_HASH__',
  'owner',
  1
FROM roles r
WHERE r.slug = 'owner'
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  active = 1;

-- 3. Grant All 14 Module Permissions to the Owner
INSERT INTO admin_permissions (admin_id, module_key, permission_level)
SELECT a.id, m.module_key, 'edit'
FROM admins a
CROSS JOIN (
  SELECT 'dashboard' AS module_key UNION ALL
  SELECT 'products' UNION ALL
  SELECT 'categories' UNION ALL
  SELECT 'inventory' UNION ALL
  SELECT 'offers' UNION ALL
  SELECT 'orders' UNION ALL
  SELECT 'customers' UNION ALL
  SELECT 'payments' UNION ALL
  SELECT 'shipping' UNION ALL
  SELECT 'reviews' UNION ALL
  SELECT 'content' UNION ALL
  SELECT 'reports' UNION ALL
  SELECT 'enquiries' UNION ALL
  SELECT 'settings'
) m
WHERE a.email = '__OWNER_EMAIL__'
ON DUPLICATE KEY UPDATE permission_level = 'edit';

-- 4. Default Store Settings (Client Palette + Placeholders)
INSERT INTO settings (
  id, brand_name, tagline, logo_text, description,
  contact_phone, whatsapp_number, contact_email, address,
  gstin, gst_rate_percent, hsn_code, currency_symbol,
  shipping_charge, free_shipping_threshold, estimated_delivery_text,
  serviceable_locations, shipping_rules, return_window_days,
  cod_enabled, online_payments_enabled, payment_methods_json,
  store_available, maintenance_mode, maintenance_message,
  seo_title, seo_description, social_links_json, footer_note,
  announcements_json, theme_colors_json,
  low_stock_message_threshold, free_shipping_label, tax_note, intro_enabled
)
VALUES (
  1,
  'Kids N Mom',
  'Thoughtful Everyday Wear for Mothers & Little Ones',
  'Kids N Mom',
  'Boutique maternity wear, nursing silhouettes, and breathable kids essentials crafted for comfort.',
  '[Client Contact Number]',
  '[Client WhatsApp Number]',
  '[Client Business Email]',
  '[Client Registered Business Address]',
  '[Client GSTIN]',
  5.00,
  '6204 / 6209',
  '₹',
  79.00,
  1499.00,
  '3-6 business days across serviceable Indian PIN codes',
  'Pan-India serviceable PIN codes (via Shiprocket courier network)',
  'Free standard shipping on prepaid and COD orders at or above threshold.',
  7,
  1,
  1,
  JSON_OBJECT('upi', true, 'card', true, 'netBanking', true, 'cod', true),
  1,
  0,
  'We are refreshing our seasonal collection and will reopen shortly.',
  'Kids N Mom — Maternity, Nursing & Organic Kids Clothing',
  'Shop breathable maternity dresses, nursing wear, organic babywear, and Mom & Me outfits.',
  JSON_OBJECT('instagram', 'https://instagram.com/', 'facebook', 'https://facebook.com/', 'pinterest', ''),
  '© Kids N Mom. All rights reserved.',
  JSON_ARRAY(
    JSON_OBJECT('id', 'ann-1', 'text', 'Free Shipping above ₹1,499 | Cash on Delivery Available', 'link', '/shop'),
    JSON_OBJECT('id', 'ann-2', 'text', 'Buy 2 & Get 10% Off | Buy 3 & Get 15% Off — Applied Automatically in Bag', 'link', '/collections/sale')
  ),
  JSON_OBJECT('bg', '#FAF7F5', 'primary', '#D81B60', 'deep', '#2B2D42', 'accent', '#B3144F', 'card', '#FFFFFF', 'soft', '#F3E8EE', 'gold', '#F4B400'),
  10,
  'All India Free Shipping',
  'Taxes included.',
  1
)
ON DUPLICATE KEY UPDATE id = id;

-- 5. Default Home Content Row
INSERT INTO home_content (
  id, brand_intro_heading, brand_intro_text,
  new_arrivals_heading, new_arrivals_subheading,
  best_sellers_heading, best_sellers_subheading,
  twinning_heading, twinning_subheading,
  lifestyle_strip_image, lifestyle_strip_heading, lifestyle_strip_subtext,
  collection_tiles_json, testimonials_json, instagram_posts_json
)
VALUES (
  1,
  'Designed Around Motherhood & Childhood',
  'Update this brand story in Admin -> Website Content once final client copy and photography are ready.',
  'New Arrivals',
  'Fresh small-batch silhouettes for everyday comfort',
  'Best Sellers',
  'Most loved styles across maternity and kids wear',
  'Mom & Me Twinning',
  'Coordinated outfits crafted in matching breathable fabrics',
  '',
  'Soft Fabrics. Gentle Fits.',
  'Replace with lifestyle banner photography from Website Content.',
  JSON_ARRAY(),
  JSON_ARRAY(),
  JSON_ARRAY()
)
ON DUPLICATE KEY UPDATE id = id;

-- 6. Policy & Informational Pages (Editable in Admin -> Website Content)
INSERT INTO pages (slug, title, sections_json, last_updated)
VALUES
  ('about-us', 'About Us', JSON_ARRAY(JSON_OBJECT('heading', 'Our Story', 'body', 'Add brand story details from Admin -> Website Content.')), CURRENT_DATE()),
  ('privacy-policy', 'Privacy Policy', JSON_ARRAY(JSON_OBJECT('heading', 'Data & DPDP Compliance', 'body', 'Publish your business privacy notice here.')), CURRENT_DATE()),
  ('terms-conditions', 'Terms & Conditions', JSON_ARRAY(JSON_OBJECT('heading', 'Store Terms', 'body', 'Publish storefront terms of service here.')), CURRENT_DATE()),
  ('shipping-policy', 'Shipping Policy', JSON_ARRAY(JSON_OBJECT('heading', 'Dispatch & Delivery', 'body', 'Publish dispatch timelines and courier terms here.')), CURRENT_DATE()),
  ('return-refund-policy', 'Return & Refund Policy', JSON_ARRAY(JSON_OBJECT('heading', 'Returns & Refunds', 'body', 'Publish eligibility window and refund processing terms here.')), CURRENT_DATE()),
  ('exchange-policy', 'Exchange Policy', JSON_ARRAY(JSON_OBJECT('heading', 'Size & Product Exchanges', 'body', 'Publish exchange terms here.')), CURRENT_DATE()),
  ('cancellation-policy', 'Cancellation Policy', JSON_ARRAY(JSON_OBJECT('heading', 'Order Cancellations', 'body', 'Orders can be cancelled before dispatch.')), CURRENT_DATE())
ON DUPLICATE KEY UPDATE title = VALUES(title);

-- 7. Default Storefront Sections (idempotent, ordered 1..4 — never overwrites admin edits)
INSERT IGNORE INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
VALUES
  ('sec-newborn-baby-clothes', 'Newborn Baby Clothes', 'newborn-baby-clothes', 'Cloud-soft organic muslin rompers, jhablas, and gentle essentials for newborns and infants.', '/placeholders/tiles/tile-baby.svg', '/placeholders/banners/cat-baby.svg', 1, 1),
  ('sec-kids-clothing', 'Kids'' Clothing (Boys & Girls)', 'kids-clothing', 'Play-ready cotton dresses, linen shirts, co-ords, and breathable festive wear for boys and girls.', '/placeholders/tiles/tile-girls.svg', '/placeholders/banners/cat-girls.svg', 2, 1),
  ('sec-maternity-wear', 'Maternity Wear (Pregnancy Clothing)', 'maternity-wear', 'Breathable, nursing-friendly silhouettes crafted for every trimester and postpartum comfort.', '/placeholders/tiles/tile-maternity.svg', '/placeholders/banners/cat-maternity.svg', 3, 1),
  ('sec-ladies-clothing', 'Ladies'' Clothing (Women''s Wear)', 'ladies-clothing', 'Effortless everyday silhouettes, lounge coordinates, and coordinated Mom & Me styles.', '/placeholders/tiles/tile-twinning.svg', '/placeholders/banners/cat-twinning.svg', 4, 1);

-- 8. Default "All ..." Collections (idempotent, one per default section)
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

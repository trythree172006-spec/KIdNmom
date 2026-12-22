-- Kids N Mom Migration 004: Idempotent Default Sections & Default "All ..." Collections
-- Target: MySQL 8.0+ / MariaDB 10.4+ (InnoDB, utf8mb4_unicode_ci)
-- Safe to run multiple times: never duplicates rows and never overwrites custom admin edits.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Rename older seeded section names ONLY if they still have the old seeded name
UPDATE sections
SET name = 'Newborn Baby Clothes', display_order = 1
WHERE slug = 'newborn-baby-clothes'
  AND name = 'Newborn Baby Clothes';

UPDATE sections
SET name = 'Kids'' Clothing (Boys & Girls)', display_order = 2
WHERE slug = 'kids-clothing'
  AND name IN ('Kids'' Clothing', 'Kids Clothing');

UPDATE sections
SET name = 'Maternity Wear (Pregnancy Clothing)', display_order = 3
WHERE slug = 'maternity-wear'
  AND name = 'Maternity Wear';

UPDATE sections
SET name = 'Ladies'' Clothing (Women''s Wear)', display_order = 4
WHERE slug = 'ladies-clothing'
  AND name IN ('Ladies'' Clothing', 'Ladies Clothing');

-- 2. Insert the 4 default sections ONLY if no section with that slug exists (never overwrite admin edits)
INSERT IGNORE INTO sections (public_id, name, slug, description, image, banner, display_order, enabled)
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
    'sec-kids-clothing',
    'Kids'' Clothing (Boys & Girls)',
    'kids-clothing',
    'Play-ready cotton dresses, linen shirts, co-ords, and breathable festive wear for boys and girls.',
    '/placeholders/tiles/tile-girls.svg',
    '/placeholders/banners/cat-girls.svg',
    2,
    1
  ),
  (
    'sec-maternity-wear',
    'Maternity Wear (Pregnancy Clothing)',
    'maternity-wear',
    'Breathable, nursing-friendly silhouettes crafted for every trimester and postpartum comfort.',
    '/placeholders/tiles/tile-maternity.svg',
    '/placeholders/banners/cat-maternity.svg',
    3,
    1
  ),
  (
    'sec-ladies-clothing',
    'Ladies'' Clothing (Women''s Wear)',
    'ladies-clothing',
    'Effortless everyday silhouettes, lounge coordinates, and coordinated Mom & Me styles.',
    '/placeholders/tiles/tile-twinning.svg',
    '/placeholders/banners/cat-twinning.svg',
    4,
    1
  );

-- 3. Ensure one default "All <section short name>" collection exists inside each section
INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT
  'cat-all-newborn-baby-clothes',
  s.id,
  'All Newborn Baby Clothes',
  'all-newborn-baby-clothes',
  'Every newborn essential in one collection',
  'All products in Newborn Baby Clothes.',
  '/placeholders/tiles/tile-baby.svg',
  '/placeholders/banners/cat-baby.svg',
  0,
  1
FROM sections s
WHERE s.slug = 'newborn-baby-clothes';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT
  'cat-all-kids-clothing',
  s.id,
  'All Kids'' Clothing',
  'all-kids-clothing',
  'Every kids style for boys and girls',
  'All products in Kids'' Clothing (Boys & Girls).',
  '/placeholders/tiles/tile-girls.svg',
  '/placeholders/banners/cat-girls.svg',
  0,
  1
FROM sections s
WHERE s.slug = 'kids-clothing';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT
  'cat-all-maternity-wear',
  s.id,
  'All Maternity Wear',
  'all-maternity-wear',
  'Every pregnancy and nursing silhouette',
  'All products in Maternity Wear (Pregnancy Clothing).',
  '/placeholders/tiles/tile-maternity.svg',
  '/placeholders/banners/cat-maternity.svg',
  0,
  1
FROM sections s
WHERE s.slug = 'maternity-wear';

INSERT IGNORE INTO categories (public_id, section_id, name, slug, tagline, description, tile_image, banner_image, display_order, enabled)
SELECT
  'cat-all-ladies-clothing',
  s.id,
  'All Ladies'' Clothing',
  'all-ladies-clothing',
  'Every women''s wear style in one collection',
  'All products in Ladies'' Clothing (Women''s Wear).',
  '/placeholders/tiles/tile-twinning.svg',
  '/placeholders/banners/cat-twinning.svg',
  0,
  1
FROM sections s
WHERE s.slug = 'ladies-clothing';

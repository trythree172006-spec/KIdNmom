-- Kid N Mom Migration 006: Update brand name text to "Kid N Mom"
-- Idempotent: safe to run more than once. Does NOT modify "Kids' Clothing" or unrelated rows.
-- Run manually in phpMyAdmin / MySQL when ready (not auto-executed).

SET NAMES utf8mb4;

-- 1. Update column defaults for fresh rows in settings
ALTER TABLE settings
  MODIFY COLUMN brand_name VARCHAR(140) NOT NULL DEFAULT 'Kid N Mom',
  MODIFY COLUMN logo_text  VARCHAR(140) NOT NULL DEFAULT 'Kid N Mom';

-- 2. Update brand name text in settings (columns + announcements_json)
UPDATE settings
SET
  brand_name = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    brand_name,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  logo_text = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    logo_text,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  tagline = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    tagline,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  description = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    description,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  seo_title = CASE
    WHEN seo_title IS NULL THEN NULL
    ELSE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
      seo_title,
      'Kids N Mom', 'Kid N Mom'),
      'KIDS N MOM', 'Kid N Mom'),
      'Kids n Mom', 'Kid N Mom'),
      'kids n mom', 'Kid N Mom'),
      'KIDn mom', 'Kid N Mom'),
      'KIDn Mom', 'Kid N Mom'),
      'Kidn mom', 'Kid N Mom'),
      'kidn mom', 'Kid N Mom')
  END,
  seo_description = CASE
    WHEN seo_description IS NULL THEN NULL
    ELSE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
      seo_description,
      'Kids N Mom', 'Kid N Mom'),
      'KIDS N MOM', 'Kid N Mom'),
      'Kids n Mom', 'Kid N Mom'),
      'kids n mom', 'Kid N Mom'),
      'KIDn mom', 'Kid N Mom'),
      'KIDn Mom', 'Kid N Mom'),
      'Kidn mom', 'Kid N Mom'),
      'kidn mom', 'Kid N Mom')
  END,
  footer_note = CASE
    WHEN footer_note IS NULL THEN NULL
    ELSE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
      footer_note,
      'Kids N Mom', 'Kid N Mom'),
      'KIDS N MOM', 'Kid N Mom'),
      'Kids n Mom', 'Kid N Mom'),
      'kids n mom', 'Kid N Mom'),
      'KIDn mom', 'Kid N Mom'),
      'KIDn Mom', 'Kid N Mom'),
      'Kidn mom', 'Kid N Mom'),
      'kidn mom', 'Kid N Mom')
  END,
  maintenance_message = CASE
    WHEN maintenance_message IS NULL THEN NULL
    ELSE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
      maintenance_message,
      'Kids N Mom', 'Kid N Mom'),
      'KIDS N MOM', 'Kid N Mom'),
      'Kids n Mom', 'Kid N Mom'),
      'kids n mom', 'Kid N Mom'),
      'KIDn mom', 'Kid N Mom'),
      'KIDn Mom', 'Kid N Mom'),
      'Kidn mom', 'Kid N Mom'),
      'kidn mom', 'Kid N Mom')
  END,
  announcements_json = CASE
    WHEN announcements_json IS NULL THEN NULL
    ELSE CAST(
      REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        CAST(announcements_json AS CHAR),
        'Kids N Mom', 'Kid N Mom'),
        'KIDS N MOM', 'Kid N Mom'),
        'Kids n Mom', 'Kid N Mom'),
        'kids n mom', 'Kid N Mom'),
        'KIDn mom', 'Kid N Mom'),
        'KIDn Mom', 'Kid N Mom'),
        'Kidn mom', 'Kid N Mom'),
        'kidn mom', 'Kid N Mom')
      AS JSON
    )
  END
WHERE
  LOWER(brand_name) LIKE '%kids n mom%' OR LOWER(brand_name) LIKE '%kidn mom%'
  OR LOWER(logo_text) LIKE '%kids n mom%' OR LOWER(logo_text) LIKE '%kidn mom%'
  OR LOWER(tagline) LIKE '%kids n mom%' OR LOWER(tagline) LIKE '%kidn mom%'
  OR LOWER(description) LIKE '%kids n mom%' OR LOWER(description) LIKE '%kidn mom%'
  OR LOWER(COALESCE(seo_title, '')) LIKE '%kids n mom%' OR LOWER(COALESCE(seo_title, '')) LIKE '%kidn mom%'
  OR LOWER(COALESCE(seo_description, '')) LIKE '%kids n mom%' OR LOWER(COALESCE(seo_description, '')) LIKE '%kidn mom%'
  OR LOWER(COALESCE(footer_note, '')) LIKE '%kids n mom%' OR LOWER(COALESCE(footer_note, '')) LIKE '%kidn mom%'
  OR LOWER(COALESCE(maintenance_message, '')) LIKE '%kids n mom%' OR LOWER(COALESCE(maintenance_message, '')) LIKE '%kidn mom%'
  OR LOWER(COALESCE(CAST(announcements_json AS CHAR), '')) LIKE '%kids n mom%'
  OR LOWER(COALESCE(CAST(announcements_json AS CHAR), '')) LIKE '%kidn mom%';

-- 3. Update brand name text in pages (title + sections_json)
UPDATE pages
SET
  title = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    title,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  sections_json = CAST(
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
      CAST(sections_json AS CHAR),
      'Kids N Mom', 'Kid N Mom'),
      'KIDS N MOM', 'Kid N Mom'),
      'Kids n Mom', 'Kid N Mom'),
      'kids n mom', 'Kid N Mom'),
      'KIDn mom', 'Kid N Mom'),
      'KIDn Mom', 'Kid N Mom'),
      'Kidn mom', 'Kid N Mom'),
      'kidn mom', 'Kid N Mom')
    AS JSON
  )
WHERE
  LOWER(title) LIKE '%kids n mom%' OR LOWER(title) LIKE '%kidn mom%'
  OR LOWER(CAST(sections_json AS CHAR)) LIKE '%kids n mom%'
  OR LOWER(CAST(sections_json AS CHAR)) LIKE '%kidn mom%';

-- 4. Update brand name text in banners
UPDATE banners
SET
  eyebrow = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    eyebrow,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  heading = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    heading,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  offer_text = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    offer_text,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom'),
  cta_text = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    cta_text,
    'Kids N Mom', 'Kid N Mom'),
    'KIDS N MOM', 'Kid N Mom'),
    'Kids n Mom', 'Kid N Mom'),
    'kids n mom', 'Kid N Mom'),
    'KIDn mom', 'Kid N Mom'),
    'KIDn Mom', 'Kid N Mom'),
    'Kidn mom', 'Kid N Mom'),
    'kidn mom', 'Kid N Mom')
WHERE
  LOWER(eyebrow) LIKE '%kids n mom%' OR LOWER(eyebrow) LIKE '%kidn mom%'
  OR LOWER(heading) LIKE '%kids n mom%' OR LOWER(heading) LIKE '%kidn mom%'
  OR LOWER(offer_text) LIKE '%kids n mom%' OR LOWER(offer_text) LIKE '%kidn mom%'
  OR LOWER(cta_text) LIKE '%kids n mom%' OR LOWER(cta_text) LIKE '%kidn mom%';

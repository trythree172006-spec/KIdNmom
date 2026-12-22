-- Kids N Mom Migration 005: Soft Pastel Boutique Default Theme Palette
-- Target: MySQL 8.0+ / MariaDB 10.4+
-- Safe & idempotent: updates settings.theme_colors_json ONLY if it is NULL
-- or still using the previous default palette (#B39180 / #5E4538).

SET NAMES utf8mb4;

UPDATE settings
SET theme_colors_json = JSON_OBJECT(
  'bg', '#FAF7F5',
  'primary', '#D81B60',
  'deep', '#2B2D42',
  'accent', '#B3144F',
  'card', '#FFFFFF',
  'soft', '#F3E8EE',
  'gold', '#F4B400'
)
WHERE id = 1
  AND (
    theme_colors_json IS NULL
    OR (
      UPPER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(theme_colors_json, '$.primary')), '')) = '#B39180'
      AND UPPER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(theme_colors_json, '$.deep')), '')) = '#5E4538'
    )
  );

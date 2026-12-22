-- Kids N Mom Migration 003: Add intro_enabled setting
-- Target: MySQL 8.0+ / MariaDB 10.4+ (InnoDB, utf8mb4_unicode_ci)

SET NAMES utf8mb4;
SET time_zone = '+00:00';

ALTER TABLE settings
  ADD COLUMN intro_enabled TINYINT(1) NOT NULL DEFAULT 1;

-- 002_content_schema.sql already creates these columns on a fresh database.
-- This migration only adds the ones missing on databases created before that.
SET @places_ddl = CONCAT_WS(', ',
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'provider'),
    NULL, 'ADD COLUMN provider VARCHAR(20) NOT NULL DEFAULT ''internal'' AFTER region'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'provider_place_id'),
    NULL, 'ADD COLUMN provider_place_id VARCHAR(160) NULL AFTER provider'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'phone'),
    NULL, 'ADD COLUMN phone VARCHAR(60) NULL AFTER provider_place_id'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'website_url'),
    NULL, 'ADD COLUMN website_url VARCHAR(255) NULL AFTER phone'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'provider_url'),
    NULL, 'ADD COLUMN provider_url VARCHAR(255) NULL AFTER website_url'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'opening_hours_json'),
    NULL, 'ADD COLUMN opening_hours_json JSON NULL AFTER provider_url'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'raw_payload_json'),
    NULL, 'ADD COLUMN raw_payload_json JSON NULL AFTER opening_hours_json'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'places' AND COLUMN_NAME = 'last_synced_at'),
    NULL, 'ADD COLUMN last_synced_at DATETIME NULL AFTER raw_payload_json')
);

SET @places_ddl = IF(@places_ddl = '', 'SELECT 1', CONCAT('ALTER TABLE places ', @places_ddl));

PREPARE places_stmt FROM @places_ddl;
EXECUTE places_stmt;
DEALLOCATE PREPARE places_stmt;

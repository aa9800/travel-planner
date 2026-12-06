SET NAMES utf8mb4;

SET @trips_ddl = CONCAT_WS(', ',
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trips' AND COLUMN_NAME = 'title_en'),
    NULL, 'ADD COLUMN title_en VARCHAR(120) NULL AFTER title'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trips' AND COLUMN_NAME = 'destination_en'),
    NULL, 'ADD COLUMN destination_en VARCHAR(100) NULL AFTER destination')
);

SET @trips_ddl = IF(@trips_ddl = '', 'SELECT 1', CONCAT('ALTER TABLE trips ', @trips_ddl));

PREPARE trips_stmt FROM @trips_ddl;
EXECUTE trips_stmt;
DEALLOCATE PREPARE trips_stmt;

SET @community_routes_ddl = CONCAT_WS(', ',
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_routes' AND COLUMN_NAME = 'title_en'),
    NULL, 'ADD COLUMN title_en VARCHAR(120) NULL AFTER title'),
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'community_routes' AND COLUMN_NAME = 'description_en'),
    NULL, 'ADD COLUMN description_en TEXT NULL AFTER description')
);

SET @community_routes_ddl = IF(@community_routes_ddl = '', 'SELECT 1', CONCAT('ALTER TABLE community_routes ', @community_routes_ddl));

PREPARE community_routes_stmt FROM @community_routes_ddl;
EXECUTE community_routes_stmt;
DEALLOCATE PREPARE community_routes_stmt;

UPDATE trips
SET
  title_en = CASE id
    WHEN 13001 THEN 'East Jeju Coastal Drive (3 Days)'
    WHEN 13002 THEN 'Gangneung to Sokcho East Coast Drive (2 Days)'
    WHEN 13003 THEN 'Busan Coastal Night Drive (2 Days)'
    WHEN 13004 THEN 'Gyeongju Historic Heritage Drive (2 Days)'
    WHEN 13005 THEN 'Yeosu Night Sea Drive (2 Days)'
    WHEN 13006 THEN 'Suwon Fortress Night Drive (1 Day)'
    WHEN 13007 THEN 'Jeonju Hanok Food Drive (1 Day)'
    WHEN 13008 THEN 'Namhae Coastal Drive (2 Days)'
    WHEN 13009 THEN 'Hokkaido Biei & Furano Drive (3 Days)'
    WHEN 13010 THEN 'LA Coastal Drive (2 Days)'
    ELSE title_en
  END,
  destination_en = CASE id
    WHEN 13001 THEN 'Jeju'
    WHEN 13002 THEN 'Gangneung'
    WHEN 13003 THEN 'Busan'
    WHEN 13004 THEN 'Gyeongju'
    WHEN 13005 THEN 'Yeosu'
    WHEN 13006 THEN 'Suwon'
    WHEN 13007 THEN 'Jeonju'
    WHEN 13008 THEN 'Namhae'
    WHEN 13009 THEN 'Hokkaido'
    WHEN 13010 THEN 'Los Angeles'
    ELSE destination_en
  END
WHERE id BETWEEN 13001 AND 13010;

UPDATE community_routes
SET
  title_en = CASE id
    WHEN 16001 THEN 'East Jeju Coastal Drive (3 Days)'
    WHEN 16002 THEN 'Gangneung to Sokcho East Coast Drive (2 Days)'
    WHEN 16003 THEN 'Busan Coastal Night Drive (2 Days)'
    WHEN 16004 THEN 'Gyeongju Historic Heritage Drive (2 Days)'
    WHEN 16005 THEN 'Yeosu Night Sea Drive (2 Days)'
    WHEN 16006 THEN 'Suwon Fortress Night Drive (1 Day)'
    WHEN 16007 THEN 'Jeonju Hanok Food Drive (1 Day)'
    WHEN 16008 THEN 'Namhae Coastal Drive (2 Days)'
    WHEN 16009 THEN 'Hokkaido Biei & Furano Drive (3 Days)'
    WHEN 16010 THEN 'LA Coastal Drive (2 Days)'
    ELSE title_en
  END,
  description_en = CASE id
    WHEN 16001 THEN 'A one-way Jeju rental-car route along the east coast. Starts with ocean viewpoints and weaves in cafes and walks to keep driving fatigue low.'
    WHEN 16002 THEN 'A northbound coastal drive from Gangneung to Sokcho with no backtracking, cutting down on driving stress.'
    WHEN 16003 THEN 'A Busan road trip splitting Haeundae and Nampo by day to avoid overlap, placing night-view stops in the evening.'
    WHEN 16004 THEN 'Separates Hwangnidan-gil and downtown relics from Bulguksa by day to minimize detours, keeping walkable spots grouped together.'
    WHEN 16005 THEN 'Splits Odongdo and the old town from Dolsan by day to highlight Yeosu''s night views without tangled driving legs.'
    WHEN 16006 THEN 'A compact 1-day Suwon Hwaseong loop linking fortress, cafe, market, and night views with short walks after parking.'
    WHEN 16007 THEN 'A 1-day Jeonju route pairing food and photo spots around Hanok Village, designed for easy short walks after parking.'
    WHEN 16008 THEN 'A 2-day Namhae road trip grouping western and southern coastal stops into separate days to cut long drives.'
    WHEN 16009 THEN 'A 3-day rental-car itinerary along the Blue Pond, Biei, and Furano corridor, organized by day to avoid backtracking.'
    WHEN 16010 THEN 'Splits LA''s west coast beaches and city viewpoints across two days for a smoother, drive-optimized itinerary.'
    ELSE description_en
  END
WHERE id BETWEEN 16001 AND 16010;

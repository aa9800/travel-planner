SET NAMES utf8mb4;

SET @users_ddl = CONCAT_WS(', ',
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'nickname_en'),
    NULL, 'ADD COLUMN nickname_en VARCHAR(60) NULL AFTER nickname')
);

SET @users_ddl = IF(@users_ddl = '', 'SELECT 1', CONCAT('ALTER TABLE users ', @users_ddl));

PREPARE users_stmt FROM @users_ddl;
EXECUTE users_stmt;
DEALLOCATE PREPARE users_stmt;

SET @route_tags_ddl = CONCAT_WS(', ',
  IF(EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'route_tags' AND COLUMN_NAME = 'tag_name_en'),
    NULL, 'ADD COLUMN tag_name_en VARCHAR(60) NULL AFTER tag_name')
);

SET @route_tags_ddl = IF(@route_tags_ddl = '', 'SELECT 1', CONCAT('ALTER TABLE route_tags ', @route_tags_ddl));

PREPARE route_tags_stmt FROM @route_tags_ddl;
EXECUTE route_tags_stmt;
DEALLOCATE PREPARE route_tags_stmt;

UPDATE users
SET
  nickname_en = CASE id
    WHEN 12001 THEN 'Weekend Driver'
    WHEN 12002 THEN 'Coast Router'
    WHEN 12003 THEN 'Night View Fan'
    WHEN 12004 THEN 'Heritage Road'
    WHEN 12005 THEN 'Night Sea Mate'
    WHEN 12006 THEN 'Fortress Loop'
    WHEN 12007 THEN 'Hanok Foodie'
    WHEN 12008 THEN 'Namhae Lover'
    WHEN 12009 THEN 'Snow Drive'
    WHEN 12010 THEN 'West Coaster'
    ELSE nickname_en
  END
WHERE id BETWEEN 12001 AND 12010;

UPDATE route_tags
SET
  tag_name_en = CASE id
    WHEN 18001 THEN 'Jeju'
    WHEN 18002 THEN 'Drive'
    WHEN 18003 THEN 'Coast'
    WHEN 18004 THEN 'RentalCar'
    WHEN 18005 THEN 'Gangneung'
    WHEN 18006 THEN 'Sokcho'
    WHEN 18007 THEN 'Drive'
    WHEN 18008 THEN 'Coast'
    WHEN 18009 THEN 'Busan'
    WHEN 18010 THEN 'NightView'
    WHEN 18011 THEN 'Drive'
    WHEN 18012 THEN 'Ocean'
    WHEN 18013 THEN 'Gyeongju'
    WHEN 18014 THEN 'Heritage'
    WHEN 18015 THEN 'Drive'
    WHEN 18016 THEN 'NightView'
    WHEN 18017 THEN 'Yeosu'
    WHEN 18018 THEN 'Drive'
    WHEN 18019 THEN 'NightView'
    WHEN 18020 THEN 'CableCar'
    WHEN 18021 THEN 'Suwon'
    WHEN 18022 THEN 'NightView'
    WHEN 18023 THEN 'Drive'
    WHEN 18024 THEN 'Haenggung'
    WHEN 18025 THEN 'Jeonju'
    WHEN 18026 THEN 'Hanok'
    WHEN 18027 THEN 'Food'
    WHEN 18028 THEN 'Drive'
    WHEN 18029 THEN 'Namhae'
    WHEN 18030 THEN 'Drive'
    WHEN 18031 THEN 'Ocean'
    WHEN 18032 THEN 'Observatory'
    WHEN 18033 THEN 'Japan'
    WHEN 18034 THEN 'Hokkaido'
    WHEN 18035 THEN 'Drive'
    WHEN 18036 THEN 'Scenic'
    WHEN 18037 THEN 'USA'
    WHEN 18038 THEN 'LA'
    WHEN 18039 THEN 'Drive'
    WHEN 18040 THEN 'OceanView'
    ELSE tag_name_en
  END
WHERE id BETWEEN 18001 AND 18040;

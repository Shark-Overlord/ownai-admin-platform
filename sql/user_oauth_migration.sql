USE my_db;

SET @col_google := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user'
      AND COLUMN_NAME = 'googleSub'
);
SET @sql := IF(@col_google = 0,
    'ALTER TABLE `user` ADD COLUMN googleSub VARCHAR(128) NULL AFTER mpOpenId',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_github := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user'
      AND COLUMN_NAME = 'githubId'
);
SET @sql := IF(@col_github = 0,
    'ALTER TABLE `user` ADD COLUMN githubId VARCHAR(64) NULL AFTER googleSub',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_google := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user'
      AND INDEX_NAME = 'uk_googleSub'
);
SET @sql := IF(@idx_google = 0,
    'ALTER TABLE `user` ADD UNIQUE KEY uk_googleSub (googleSub)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_github := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'user'
      AND INDEX_NAME = 'uk_githubId'
);
SET @sql := IF(@idx_github = 0,
    'ALTER TABLE `user` ADD UNIQUE KEY uk_githubId (githubId)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

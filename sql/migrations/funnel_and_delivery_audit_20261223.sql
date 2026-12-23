-- Incremental migration: first-touch user attribution & member resource delivery audit log
-- Safe & idempotent (CREATE TABLE IF NOT EXISTS)

CREATE TABLE IF NOT EXISTS `user_attribution` (
    `userId` bigint NOT NULL COMMENT 'User ID (one first-touch row per user)',
    `visitorHash` varchar(64) NOT NULL DEFAULT '' COMMENT 'HMAC hash of visitorId',
    `landingPath` varchar(255) NOT NULL DEFAULT '/' COMMENT 'First-touch landing path',
    `sourceName` varchar(120) NOT NULL DEFAULT 'direct' COMMENT 'utmSource or referrerDomain or direct',
    `referrerDomain` varchar(120) NOT NULL DEFAULT '' COMMENT 'External referrer host',
    `utmSource` varchar(100) NOT NULL DEFAULT '' COMMENT 'utm_source',
    `utmMedium` varchar(100) NOT NULL DEFAULT '' COMMENT 'utm_medium',
    `utmCampaign` varchar(150) NOT NULL DEFAULT '' COMMENT 'utm_campaign',
    `countryName` varchar(64) NOT NULL DEFAULT '未知' COMMENT 'Resolved country/region name from IP',
    `provinceName` varchar(64) NOT NULL DEFAULT '' COMMENT 'Resolved province/state name from IP',
    `cityName` varchar(64) NOT NULL DEFAULT '' COMMENT 'Resolved city name from IP',
    `registerChannel` varchar(32) NOT NULL DEFAULT '' COMMENT 'email_code/email_password/google/github/account',
    `createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Attribution timestamp',
    PRIMARY KEY (`userId`),
    KEY `idx_user_attr_time` (`createTime`),
    KEY `idx_user_attr_country_time` (`countryName`, `createTime`),
    KEY `idx_user_attr_source_time` (`sourceName`, `createTime`),
    KEY `idx_user_attr_landing_time` (`landingPath`(120), `createTime`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='First-touch registration attribution for conversion funnel';

CREATE TABLE IF NOT EXISTS `member_delivery_log` (
    `id` bigint NOT NULL COMMENT 'Snowflake ID',
    `userId` bigint NOT NULL COMMENT 'Authenticated user ID',
    `artworkId` bigint DEFAULT NULL COMMENT 'Delivered artwork ID (nullable for style board batch)',
    `channel` varchar(32) NOT NULL COMMENT 'prompt_copy/deconstruction/source_download/design_spec/design_spec_trial/style_board/mcp_visual_ref/mcp_design_system/mcp_code',
    `clientIp` varchar(64) NOT NULL DEFAULT '' COMMENT 'Client IP',
    `countryName` varchar(64) NOT NULL DEFAULT '未知' COMMENT 'Resolved country/region name',
    `userAgent` varchar(255) NOT NULL DEFAULT '' COMMENT 'Truncated User-Agent',
    `blocked` tinyint NOT NULL DEFAULT 0 COMMENT '0=delivered, 1=rate-limited',
    `detailNote` varchar(255) NOT NULL DEFAULT '' COMMENT 'Optional note (e.g. style board ids)',
    `createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Delivery timestamp',
    PRIMARY KEY (`id`),
    KEY `idx_mdl_user_time` (`userId`, `createTime`),
    KEY `idx_mdl_artwork_time` (`artworkId`, `createTime`),
    KEY `idx_mdl_channel_time` (`channel`, `createTime`),
    KEY `idx_mdl_blocked_time` (`blocked`, `createTime`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Server-side member asset delivery audit and anti-scraping log';

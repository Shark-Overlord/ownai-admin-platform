-- Visitor geo distribution incremental migration for site_visit_event.
-- Safe additive changes only (no data deletion). Also auto-applied on startup by SiteAnalyticsGeoMigrationRunner.

ALTER TABLE site_visit_event
    ADD COLUMN countryName VARCHAR(64) NOT NULL DEFAULT '未知' COMMENT 'Resolved country/region name from IP' AFTER browserName,
    ADD COLUMN provinceName VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Resolved province/state name from IP' AFTER countryName,
    ADD COLUMN cityName VARCHAR(64) NOT NULL DEFAULT '' COMMENT 'Resolved city name from IP' AFTER provinceName,
    ADD KEY idx_site_visit_country_time (countryName, eventTime),
    ADD KEY idx_site_visit_province_time (countryName, provinceName, eventTime);

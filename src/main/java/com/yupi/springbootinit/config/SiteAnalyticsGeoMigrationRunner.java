package com.yupi.springbootinit.config;

import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Idempotently ensures geo columns ({@code countryName}, {@code provinceName}, {@code cityName})
 * and their query indexes exist on {@code site_visit_event}.
 */
@Component
@Slf4j
public class SiteAnalyticsGeoMigrationRunner implements ApplicationRunner {

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            ensureColumn(
                    "countryName",
                    "ALTER TABLE `site_visit_event` ADD COLUMN countryName VARCHAR(64) NOT NULL DEFAULT '未知' "
                            + "COMMENT 'Resolved country/region name from IP' AFTER browserName");
            ensureColumn(
                    "provinceName",
                    "ALTER TABLE `site_visit_event` ADD COLUMN provinceName VARCHAR(64) NOT NULL DEFAULT '' "
                            + "COMMENT 'Resolved province/state name from IP' AFTER countryName");
            ensureColumn(
                    "cityName",
                    "ALTER TABLE `site_visit_event` ADD COLUMN cityName VARCHAR(64) NOT NULL DEFAULT '' "
                            + "COMMENT 'Resolved city name from IP' AFTER provinceName");
            ensureIndex(
                    "idx_site_visit_country_time",
                    "ALTER TABLE `site_visit_event` ADD KEY idx_site_visit_country_time (countryName, eventTime)");
            ensureIndex(
                    "idx_site_visit_province_time",
                    "ALTER TABLE `site_visit_event` ADD KEY idx_site_visit_province_time "
                            + "(countryName, provinceName, eventTime)");
        } catch (Exception e) {
            log.warn("Skipped site analytics geo schema check: {}", e.getMessage());
        }
    }

    private void ensureColumn(String columnName, String alterSql) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.COLUMNS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_visit_event' AND COLUMN_NAME = ?",
                Integer.class, columnName);
        if (count != null && count == 0) {
            jdbcTemplate.execute(alterSql);
            log.info("Added column site_visit_event.{}", columnName);
        }
    }

    private void ensureIndex(String indexName, String alterSql) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.STATISTICS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_visit_event' AND INDEX_NAME = ?",
                Integer.class, indexName);
        if (count != null && count == 0) {
            jdbcTemplate.execute(alterSql);
            log.info("Added index {} on site_visit_event", indexName);
        }
    }
}

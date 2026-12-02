package com.yupi.springbootinit.config;

import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Idempotently ensures OAuth identity columns ({@code googleSub}, {@code githubId})
 * and their unique indexes exist on {@code user}.
 */
@Component
@Slf4j
public class UserOAuthSchemaMigrationRunner implements ApplicationRunner {

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            ensureColumn("googleSub", "ALTER TABLE `user` ADD COLUMN googleSub VARCHAR(128) NULL AFTER mpOpenId");
            ensureColumn("githubId", "ALTER TABLE `user` ADD COLUMN githubId VARCHAR(64) NULL AFTER googleSub");
            ensureIndex("uk_googleSub", "ALTER TABLE `user` ADD UNIQUE KEY uk_googleSub (googleSub)");
            ensureIndex("uk_githubId", "ALTER TABLE `user` ADD UNIQUE KEY uk_githubId (githubId)");
        } catch (Exception e) {
            log.warn("Skipped user OAuth schema check: {}", e.getMessage());
        }
    }

    private void ensureColumn(String columnName, String alterSql) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.COLUMNS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user' AND COLUMN_NAME = ?",
                Integer.class, columnName);
        if (count != null && count == 0) {
            jdbcTemplate.execute(alterSql);
            log.info("Added column user.{}", columnName);
        }
    }

    private void ensureIndex(String indexName, String alterSql) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.STATISTICS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user' AND INDEX_NAME = ?",
                Integer.class, indexName);
        if (count != null && count == 0) {
            jdbcTemplate.execute(alterSql);
            log.info("Added unique index {} on user", indexName);
        }
    }
}

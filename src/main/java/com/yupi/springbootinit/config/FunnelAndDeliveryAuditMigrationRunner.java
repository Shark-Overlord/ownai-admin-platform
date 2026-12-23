package com.yupi.springbootinit.config;

import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Idempotently creates {@code user_attribution} and {@code member_delivery_log} tables
 * for conversion funnel attribution and server-side member delivery auditing.
 */
@Component
@Slf4j
public class FunnelAndDeliveryAuditMigrationRunner implements ApplicationRunner {

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS `user_attribution` ("
                            + "`userId` bigint NOT NULL, "
                            + "`visitorHash` varchar(64) NOT NULL DEFAULT '', "
                            + "`landingPath` varchar(255) NOT NULL DEFAULT '/', "
                            + "`sourceName` varchar(120) NOT NULL DEFAULT 'direct', "
                            + "`referrerDomain` varchar(120) NOT NULL DEFAULT '', "
                            + "`utmSource` varchar(100) NOT NULL DEFAULT '', "
                            + "`utmMedium` varchar(100) NOT NULL DEFAULT '', "
                            + "`utmCampaign` varchar(150) NOT NULL DEFAULT '', "
                            + "`countryName` varchar(64) NOT NULL DEFAULT '未知', "
                            + "`provinceName` varchar(64) NOT NULL DEFAULT '', "
                            + "`cityName` varchar(64) NOT NULL DEFAULT '', "
                            + "`registerChannel` varchar(32) NOT NULL DEFAULT '', "
                            + "`createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                            + "PRIMARY KEY (`userId`), "
                            + "KEY `idx_user_attr_time` (`createTime`), "
                            + "KEY `idx_user_attr_country_time` (`countryName`, `createTime`), "
                            + "KEY `idx_user_attr_source_time` (`sourceName`, `createTime`), "
                            + "KEY `idx_user_attr_landing_time` (`landingPath`(120), `createTime`)"
                            + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS `member_delivery_log` ("
                            + "`id` bigint NOT NULL, "
                            + "`userId` bigint NOT NULL, "
                            + "`artworkId` bigint DEFAULT NULL, "
                            + "`channel` varchar(32) NOT NULL, "
                            + "`clientIp` varchar(64) NOT NULL DEFAULT '', "
                            + "`countryName` varchar(64) NOT NULL DEFAULT '未知', "
                            + "`userAgent` varchar(255) NOT NULL DEFAULT '', "
                            + "`blocked` tinyint NOT NULL DEFAULT 0, "
                            + "`detailNote` varchar(255) NOT NULL DEFAULT '', "
                            + "`createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                            + "PRIMARY KEY (`id`), "
                            + "KEY `idx_mdl_user_time` (`userId`, `createTime`), "
                            + "KEY `idx_mdl_artwork_time` (`artworkId`, `createTime`), "
                            + "KEY `idx_mdl_channel_time` (`channel`, `createTime`), "
                            + "KEY `idx_mdl_blocked_time` (`blocked`, `createTime`)"
                            + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            log.info("Ensured user_attribution and member_delivery_log tables exist.");
        } catch (Exception e) {
            log.warn("Skipped funnel/delivery audit schema check: {}", e.getMessage());
        }
    }
}

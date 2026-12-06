package com.yupi.springbootinit.config;

import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 一次性幂等价格迁移：仅当库中仍为旧早鸟价（月卡 28.80 / 永久 158.00）时升级至新三档价格（29 / 128 / 298）并关闭积分充值包；
 * 迁移完成后再次重启不会覆盖管理员在后台手动调整的价格。
 */
@Component
@Slf4j
public class MemberPricingMigrationRunner implements ApplicationRunner {

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            int updatedMonth = jdbcTemplate.update(
                    "UPDATE member_price_config SET cashPrice = 29.00, updateTime = CURRENT_TIMESTAMP "
                            + "WHERE memberLevel = 'member' AND planType = 'month' AND cashPrice = 28.80 AND isDelete = 0");
            int updatedLifetime = jdbcTemplate.update(
                    "UPDATE member_price_config SET cashPrice = 298.00, updateTime = CURRENT_TIMESTAMP "
                            + "WHERE memberLevel = 'member' AND planType = 'lifetime' AND cashPrice = 158.00 AND isDelete = 0");
            if (updatedMonth > 0 || updatedLifetime > 0) {
                int disabledRecharge = jdbcTemplate.update(
                        "UPDATE point_recharge_config SET status = 0 WHERE status = 1");
                log.info("Applied one-time member pricing migration: monthUpdated={}, lifetimeUpdated={}, rechargeDisabled={}",
                        updatedMonth, updatedLifetime, disabledRecharge);
            }
        } catch (Exception e) {
            log.warn("Skipped member pricing startup check: {}", e.getMessage());
        }
    }
}

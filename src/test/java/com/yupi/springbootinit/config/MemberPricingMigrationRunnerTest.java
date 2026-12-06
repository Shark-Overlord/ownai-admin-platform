package com.yupi.springbootinit.config;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

class MemberPricingMigrationRunnerTest {

    @Test
    void shouldMigrateLegacyPricesOnceAndPreserveSubsequentAdminEdits() {
        JdbcDataSource ds = new JdbcDataSource();
        ds.setURL("jdbc:h2:mem:member-pricing-migration;MODE=MySQL;DB_CLOSE_DELAY=-1");
        JdbcTemplate jdbc = new JdbcTemplate(ds);

        jdbc.execute("CREATE TABLE member_price_config ("
                + "id BIGINT PRIMARY KEY, memberLevel VARCHAR(32), planType VARCHAR(32), "
                + "cashPrice DECIMAL(10,2), updateTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP, isDelete TINYINT DEFAULT 0)");
        jdbc.execute("CREATE TABLE point_recharge_config ("
                + "id BIGINT PRIMARY KEY, unitPrice DECIMAL(12,2), pointsPerUnit INT, maxQuantity INT, status TINYINT)");

        jdbc.update("INSERT INTO member_price_config(id,memberLevel,planType,cashPrice,isDelete) VALUES (5,'member','month',28.80,0)");
        jdbc.update("INSERT INTO member_price_config(id,memberLevel,planType,cashPrice,isDelete) VALUES (6,'member','year',128.00,0)");
        jdbc.update("INSERT INTO member_price_config(id,memberLevel,planType,cashPrice,isDelete) VALUES (7,'member','lifetime',158.00,0)");
        jdbc.update("INSERT INTO point_recharge_config(id,unitPrice,pointsPerUnit,maxQuantity,status) VALUES (1,1.00,100,1000,1)");

        MemberPricingMigrationRunner runner = new MemberPricingMigrationRunner();
        ReflectionTestUtils.setField(runner, "jdbcTemplate", jdbc);

        runner.run(new DefaultApplicationArguments());

        assertEquals(0, new BigDecimal("29.00").compareTo(
                jdbc.queryForObject("SELECT cashPrice FROM member_price_config WHERE id = 5", BigDecimal.class)));
        assertEquals(0, new BigDecimal("128.00").compareTo(
                jdbc.queryForObject("SELECT cashPrice FROM member_price_config WHERE id = 6", BigDecimal.class)));
        assertEquals(0, new BigDecimal("298.00").compareTo(
                jdbc.queryForObject("SELECT cashPrice FROM member_price_config WHERE id = 7", BigDecimal.class)));
        assertEquals(Integer.valueOf(0),
                jdbc.queryForObject("SELECT status FROM point_recharge_config WHERE id = 1", Integer.class));

        // Simulate future admin manual price edit & re-run: must NOT overwrite admin changes
        jdbc.update("UPDATE member_price_config SET cashPrice = 328.00 WHERE id = 7");
        jdbc.update("UPDATE point_recharge_config SET status = 1 WHERE id = 1");
        runner.run(new DefaultApplicationArguments());

        assertEquals(0, new BigDecimal("328.00").compareTo(
                jdbc.queryForObject("SELECT cashPrice FROM member_price_config WHERE id = 7", BigDecimal.class)));
        assertEquals(Integer.valueOf(1),
                jdbc.queryForObject("SELECT status FROM point_recharge_config WHERE id = 1", Integer.class));
    }
}

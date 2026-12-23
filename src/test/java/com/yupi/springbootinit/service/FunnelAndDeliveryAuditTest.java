package com.yupi.springbootinit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.constant.UserConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.analytics.SiteAnalyticsOverviewVO;
import com.yupi.springbootinit.service.impl.SiteAnalyticsServiceImpl;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

class FunnelAndDeliveryAuditTest {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Shanghai");

    private JdbcTemplate db;
    private UserAttributionService attributionService;
    private MemberDeliveryAuditService deliveryAuditService;
    private SiteAnalyticsServiceImpl analyticsService;

    @BeforeEach
    void setUp() throws Exception {
        db = new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;NON_KEYWORDS=USER;DATABASE_TO_LOWER=TRUE",
                "sa", ""));

        execSqlFile("sql/site_analytics.sql");
        db.execute("CREATE TABLE user_attribution ("
                + "userId BIGINT PRIMARY KEY, visitorHash VARCHAR(64) NOT NULL DEFAULT '', "
                + "landingPath VARCHAR(255) NOT NULL DEFAULT '/', sourceName VARCHAR(120) NOT NULL DEFAULT 'direct', "
                + "referrerDomain VARCHAR(120) NOT NULL DEFAULT '', utmSource VARCHAR(100) NOT NULL DEFAULT '', "
                + "utmMedium VARCHAR(100) NOT NULL DEFAULT '', utmCampaign VARCHAR(150) NOT NULL DEFAULT '', "
                + "countryName VARCHAR(64) NOT NULL DEFAULT '未知', provinceName VARCHAR(64) NOT NULL DEFAULT '', "
                + "cityName VARCHAR(64) NOT NULL DEFAULT '', registerChannel VARCHAR(32) NOT NULL DEFAULT '', "
                + "createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        db.execute("CREATE TABLE member_delivery_log ("
                + "id BIGINT PRIMARY KEY, userId BIGINT NOT NULL, artworkId BIGINT NULL, "
                + "channel VARCHAR(32) NOT NULL, clientIp VARCHAR(64) NOT NULL DEFAULT '', "
                + "countryName VARCHAR(64) NOT NULL DEFAULT '未知', userAgent VARCHAR(255) NOT NULL DEFAULT '', "
                + "blocked TINYINT NOT NULL DEFAULT 0, detailNote VARCHAR(255) NOT NULL DEFAULT '', "
                + "createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        db.execute("CREATE TABLE user (id BIGINT PRIMARY KEY, userAccount VARCHAR(100), userName VARCHAR(100), "
                + "userEmail VARCHAR(120), userRole VARCHAR(32) DEFAULT 'user', isDelete INT DEFAULT 0, createTime DATETIME DEFAULT CURRENT_TIMESTAMP)");
        db.execute("CREATE TABLE artwork (id BIGINT PRIMARY KEY, title VARCHAR(200), isDelete INT DEFAULT 0)");
        db.execute("CREATE TABLE member_order (id BIGINT PRIMARY KEY, userId BIGINT, orderStatus VARCHAR(32), "
                + "orderAmount DECIMAL(10,2), currency VARCHAR(16), payTime DATETIME, createTime DATETIME DEFAULT CURRENT_TIMESTAMP)");
        db.execute("CREATE TABLE blog_book(id BIGINT PRIMARY KEY, title VARCHAR(100), slug VARCHAR(100), memberOnly INT DEFAULT 0, status VARCHAR(20), isDelete INT DEFAULT 0, updateTime DATETIME)");
        db.execute("CREATE TABLE blog_chapter(id BIGINT PRIMARY KEY, bookId BIGINT, title VARCHAR(100), isDelete INT DEFAULT 0)");
        db.execute("CREATE TABLE blog_post(id BIGINT PRIMARY KEY, chapterId BIGINT, title VARCHAR(100), slug VARCHAR(100), memberOnly INT DEFAULT 0, status VARCHAR(20), isDelete INT DEFAULT 0, updateTime DATETIME)");
        db.execute("CREATE TABLE blog_post_read_event(id BIGINT PRIMARY KEY, postId BIGINT, bookId BIGINT, readerKey VARCHAR(100))");
        db.execute("CREATE TABLE blog_book_favorite(id BIGINT PRIMARY KEY, bookId BIGINT, isDelete INT DEFAULT 0)");
        db.execute("CREATE TABLE blog_post_favorite(id BIGINT PRIMARY KEY, postId BIGINT, isDelete INT DEFAULT 0)");

        attributionService = new UserAttributionService(db);
        ReflectionTestUtils.setField(attributionService, "hashSecret", "test-secret");

        deliveryAuditService = new MemberDeliveryAuditService(db);
        ReflectionTestUtils.setField(deliveryAuditService, "memberHourlyLimit", 3);
        ReflectionTestUtils.setField(deliveryAuditService, "freeDesignSpecTrialLimit", 2);

        analyticsService = new SiteAnalyticsServiceImpl(db);
        ReflectionTestUtils.setField(analyticsService, "hashSecret", "test-secret");
    }

    private void execSqlFile(String path) throws Exception {
        String schema = new String(Files.readAllBytes(Paths.get(path)), StandardCharsets.UTF_8);
        for (String statement : schema.replaceAll("(?m)^--.*$", "").split(";")) {
            if (!statement.trim().isEmpty()) {
                db.execute(statement);
            }
        }
    }

    @Test
    void shouldRecordFirstTouchAttributionAndComputeFunnelByCountryAndSource() {
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        Timestamp now = Timestamp.from(today.atTime(10, 0).atZone(BUSINESS_ZONE).toInstant());

        // 2 visits: 1 from Google to /topics/glsl-shaders, 1 direct to /
        db.update("INSERT INTO site_visit_event (id, visitorHash, userId, pagePath, sourceName, countryName, deviceType, browserName, eventTime, createTime) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                1L, "v_us_1", null, "/topics/glsl-shaders", "google", "美国", "desktop", "Chrome", now, now);
        db.update("INSERT INTO site_visit_event (id, visitorHash, userId, pagePath, sourceName, countryName, deviceType, browserName, eventTime, createTime) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                2L, "v_cn_1", null, "/", "direct", "中国", "desktop", "Chrome", now, now);

        // User 101 registers via Google landing on /topics/glsl-shaders
        db.update("INSERT INTO user (id, userAccount, userName, userEmail, isDelete, createTime) VALUES (101, 'us_dev', 'US Dev', 'us@example.com', 0, ?)", now);
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.addHeader(UserAttributionService.HEADER_VISITOR_ID, "visitor_us_1234567890");
        req.addHeader(UserAttributionService.HEADER_LANDING_PATH, "/topics/glsl-shaders?ref=x");
        req.addHeader(UserAttributionService.HEADER_UTM_SOURCE, "google");
        attributionService.recordFirstTouch(101L, "google", req);

        // Re-invoking must NOT overwrite first-touch
        MockHttpServletRequest secondReq = new MockHttpServletRequest();
        secondReq.addHeader(UserAttributionService.HEADER_LANDING_PATH, "/pricing");
        secondReq.addHeader(UserAttributionService.HEADER_UTM_SOURCE, "direct");
        attributionService.recordFirstTouch(101L, "email_code", secondReq);

        Map<String, Object> row = db.queryForMap("SELECT landingPath, sourceName, registerChannel FROM user_attribution WHERE userId = 101");
        assertEquals("/topics/glsl-shaders", row.get("LANDINGPATH"));
        assertEquals("google", row.get("SOURCENAME"));
        assertEquals("google", row.get("REGISTERCHANNEL"));

        // Update country to 美国 to simulate IP geo resolution and add completed USD order
        db.update("UPDATE user_attribution SET countryName = '美国' WHERE userId = 101");
        db.update("INSERT INTO member_order (id, userId, orderStatus, orderAmount, currency, payTime, createTime) "
                + "VALUES (501, 101, 'completed', 39.00, 'USD', ?, ?)", now, now);

        SiteAnalyticsOverviewVO overview = analyticsService.getOverview(today, today);
        SiteAnalyticsOverviewVO.ConversionFunnel funnel = overview.getConversionFunnel();
        assertEquals(2L, funnel.getVisitors());
        assertEquals(1L, funnel.getRegistrations());
        assertEquals(1L, funnel.getPayingUsers());
        assertEquals(1L, funnel.getPaidOrders());
        assertEquals(39.0, funnel.getPaidRevenueUsd());
        assertEquals(0.0, funnel.getPaidRevenueCny());
        assertEquals(50.0, funnel.getRegisterRate());
        assertTrue(funnel.getByCountry().stream()
                .anyMatch(c -> "美国".equals(c.getName()) && c.getRegistrations() == 1L && c.getPayingUsers() == 1L && c.getPaidRevenueUsd() == 39.0));
        assertTrue(funnel.getByLandingPath().stream()
                .anyMatch(p -> "/topics/glsl-shaders".equals(p.getName()) && p.getPayingUsers() == 1L));
    }

    @Test
    void shouldAuditDeliveriesEnforceHourlyLimitAndExemptAdmins() {
        db.update("INSERT INTO user (id, userAccount, userName, userEmail, userRole) VALUES (201, 'mem1', 'Member 1', 'm1@test.com', 'user')");
        db.update("INSERT INTO user (id, userAccount, userName, userEmail, userRole) VALUES (202, 'adm1', 'Admin 1', 'a1@test.com', 'admin')");
        db.update("INSERT INTO artwork (id, title) VALUES (9001, 'Minimal Dark Hero')");

        User member = new User();
        member.setId(201L);
        member.setUserRole(UserConstant.DEFAULT_ROLE);

        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setRemoteAddr("203.0.113.10");
        req.addHeader("User-Agent", "Mozilla/5.0 Chrome/130");

        // 3 allowed deliveries (limit = 3)
        deliveryAuditService.checkAndRecord(member, 9001L, MemberDeliveryAuditService.CHANNEL_PROMPT_COPY, req);
        deliveryAuditService.checkAndRecord(member, 9001L, MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC_TRIAL, req);
        deliveryAuditService.checkAndRecord(member, 9001L, MemberDeliveryAuditService.CHANNEL_SOURCE_DOWNLOAD, req);

        // 4th within same hour must be blocked with TOO_MANY_REQUESTS (42900)
        BusinessException ex = assertThrows(BusinessException.class, () ->
                deliveryAuditService.checkAndRecord(member, 9001L, MemberDeliveryAuditService.CHANNEL_PROMPT_COPY, req));
        assertEquals(ErrorCode.TOO_MANY_REQUESTS.getCode(), ex.getCode());

        // Trial count check: 1 distinct artwork used
        assertEquals(1, deliveryAuditService.countTrialUsage(201L));
        assertEquals(1, deliveryAuditService.getRemainingTrials(201L));
        assertTrue(deliveryAuditService.hasTrialForArtwork(201L, 9001L));
        assertFalse(deliveryAuditService.hasTrialForArtwork(201L, 9002L));

        // Admin is exempt from rate limit
        User admin = new User();
        admin.setId(202L);
        admin.setUserRole(UserConstant.ADMIN_ROLE);
        for (int i = 0; i < 5; i++) {
            deliveryAuditService.checkAndRecord(admin, 9001L, MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC, req);
        }

        // Admin audit query returns records and blocked counts
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        Map<String, Object> audit = deliveryAuditService.queryDeliveryAudit(today, today, 201L, null, null, null, 1, 20);
        assertEquals(4L, ((Number) audit.get("total")).longValue());
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> records = (List<Map<String, Object>>) audit.get("records");
        assertEquals(4, records.size());
    }
}

package com.yupi.springbootinit.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.extension.spring.MybatisSqlSessionFactoryBean;
import com.yupi.springbootinit.config.AlipayProperties;
import com.yupi.springbootinit.config.CreemProperties;
import com.yupi.springbootinit.controller.CreemPaymentController;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.mapper.MemberOrderMapper;
import com.yupi.springbootinit.mapper.UserMapper;
import com.yupi.springbootinit.model.dto.member.MemberPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentResumeRequest;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.member.MemberPaymentCreateVO;
import com.yupi.springbootinit.model.vo.member.MemberPaymentStatusVO;
import com.yupi.springbootinit.service.creem.CreemCheckoutQueryResult;
import com.yupi.springbootinit.service.creem.CreemCheckoutSession;
import com.yupi.springbootinit.service.creem.CreemPaymentGateway;
import com.yupi.springbootinit.service.creem.HttpCreemPaymentGateway;
import com.yupi.springbootinit.service.impl.CreemMemberPaymentServiceImpl;
import com.yupi.springbootinit.service.impl.CreemMemberPaymentSettlementService;
import com.yupi.springbootinit.service.impl.MemberServiceImpl;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import jakarta.annotation.Resource;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.sql.DataSource;
import org.apache.ibatis.session.SqlSessionFactory;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.junit.jupiter.SpringExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.annotation.EnableTransactionManagement;

@ExtendWith(SpringExtension.class)
@ContextConfiguration(classes = CreemMemberPaymentIntegrationTest.Config.class)
class CreemMemberPaymentIntegrationTest {

    private static final String TEST_WEBHOOK_SECRET = "whsec_test_ownai_secret_2026";

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    static class Config {
        @Bean DataSource dataSource() {
            JdbcDataSource ds = new JdbcDataSource();
            ds.setURL("jdbc:h2:mem:creem-payment;MODE=MySQL;NON_KEYWORDS=USER;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000");
            return ds;
        }
        @Bean DataSourceTransactionManager transactionManager(DataSource ds) {
            return new DataSourceTransactionManager(ds);
        }
        @Bean SqlSessionFactory sqlSessionFactory(DataSource ds) throws Exception {
            MybatisConfiguration config = new MybatisConfiguration();
            config.setMapUnderscoreToCamelCase(false);
            config.addMapper(UserMapper.class);
            config.addMapper(MemberOrderMapper.class);
            MybatisSqlSessionFactoryBean factory = new MybatisSqlSessionFactoryBean();
            factory.setDataSource(ds);
            factory.setConfiguration(config);
            return factory.getObject();
        }
        @Bean SqlSessionTemplate session(SqlSessionFactory f) { return new SqlSessionTemplate(f); }
        @Bean UserMapper userMapper(SqlSessionTemplate s) { return s.getMapper(UserMapper.class); }
        @Bean MemberOrderMapper memberOrderMapper(SqlSessionTemplate s) { return s.getMapper(MemberOrderMapper.class); }
        @Bean MemberPriceConfigService memberPriceConfigService() { return mock(MemberPriceConfigService.class); }
        @Bean UserService userService(UserMapper userMapper) {
            UserService mockUserService = mock(UserService.class);
            when(mockUserService.getById(any())).thenAnswer(inv -> userMapper.selectById((Long) inv.getArgument(0)));
            return mockUserService;
        }
        @Bean AlipayProperties alipayProperties() { return new AlipayProperties(); }
        @Bean CreemProperties creemProperties() {
            CreemProperties props = new CreemProperties();
            props.setEnabled(true);
            props.setApiKey("creem_test_key_123");
            props.setWebhookSecret(TEST_WEBHOOK_SECRET);
            return props;
        }
        @Bean CreemPaymentGateway creemPaymentGateway(CreemProperties props) {
            HttpCreemPaymentGateway realVerifier = new HttpCreemPaymentGateway();
            ReflectionTestUtils.setField(realVerifier, "creemProperties", props);
            CreemPaymentGateway gateway = mock(CreemPaymentGateway.class);
            when(gateway.verifyWebhookSignature(any(), any())).thenAnswer(
                    inv -> realVerifier.verifyWebhookSignature(inv.getArgument(0), inv.getArgument(1)));
            return gateway;
        }
        @Bean MemberService memberService() { return new MemberServiceImpl(); }
        @Bean CreemMemberPaymentSettlementService settlementService() { return new CreemMemberPaymentSettlementService(); }
        @Bean CreemMemberPaymentService creemMemberPaymentService() { return new CreemMemberPaymentServiceImpl(); }
    }

    @Resource DataSource dataSource;
    @Resource CreemMemberPaymentService creemService;
    @Resource CreemPaymentGateway gateway;
    @Resource CreemProperties creemProperties;
    @Resource MemberOrderMapper memberOrderMapper;
    @Resource UserMapper userMapper;
    JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        clearInvocations(gateway);
        jdbc = new JdbcTemplate(dataSource);
        for (Class<?> entity : Arrays.asList(User.class, MemberOrder.class)) {
            String table = entity.getAnnotation(TableName.class).value();
            jdbc.execute("DROP TABLE IF EXISTS " + table);
            List<String> cols = new ArrayList<>();
            for (Field field : entity.getDeclaredFields()) {
                if (Modifier.isStatic(field.getModifiers())) continue;
                TableField tf = field.getAnnotation(TableField.class);
                if (tf != null && !tf.exist()) continue;
                String type = field.getType() == Long.class ? "BIGINT"
                        : field.getType() == Integer.class ? "INT"
                        : field.getType() == Date.class ? "TIMESTAMP"
                        : field.getType() == BigDecimal.class ? "DECIMAL(10,2)"
                        : "VARCHAR(1024)";
                cols.add(field.getName() + " " + type
                        + ("id".equals(field.getName()) ? " PRIMARY KEY"
                        : "isDelete".equals(field.getName()) ? " DEFAULT 0" : ""));
            }
            jdbc.execute("CREATE TABLE " + table + " (" + String.join(",", cols) + ")");
        }
        jdbc.update("INSERT INTO user(id, userAccount, userEmail, memberLevel, pointBalance) VALUES (42, 'alice@example.com', 'alice@example.com', 'normal', 0)");
    }

    private User loginUser() {
        return userMapper.selectById(42L);
    }

    private static String signHmacSha256(byte[] rawBody, String secret) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] digest = mac.doFinal(rawBody);
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    @Test
    void testKeyAutoRoutesToCreemSandboxBaseUrl() {
        assertEquals("https://test-api.creem.io", creemProperties.resolveEffectiveBaseUrl());
    }

    @Test
    void createResumeAndWebhookSettleIdempotentlyWhileBlockingTampering() throws Exception {
        when(gateway.createCheckout(any())).thenReturn(
                new CreemCheckoutSession("ch_live_001", "https://checkout.creem.io/ch_live_001"));

        MemberPaymentCreateRequest req = new MemberPaymentCreateRequest();
        req.setPlanType("lifetime");
        req.setPaymentChannel("creem");
        req.setRequestId("req_lifetime_001");

        MemberPaymentCreateVO created = creemService.createPayment(req, loginUser());
        assertEquals("creem", created.getPaymentChannel());
        assertEquals("https://checkout.creem.io/ch_live_001", created.getCheckoutUrl());

        MemberOrder saved = memberOrderMapper.selectByOrderNoForUpdate(created.getOrderNo());
        assertEquals("USD", saved.getCurrency());
        assertEquals(0, new BigDecimal("79.00").compareTo(saved.getOrderAmount()));
        assertEquals(Long.valueOf(7900L), saved.getAmountMinor());
        assertEquals("ch_live_001", saved.getThirdPartyOrderNo());

        // Second different requestId while pending must fail with unfinished order message, and resume must work
        MemberPaymentCreateRequest secondReq = new MemberPaymentCreateRequest();
        secondReq.setPlanType("year");
        secondReq.setPaymentChannel("creem");
        secondReq.setRequestId("req_year_002");
        BusinessException pendingEx = assertThrows(BusinessException.class,
                () -> creemService.createPayment(secondReq, loginUser()));
        assertTrue(pendingEx.getMessage().contains(created.getOrderNo()));

        MemberPaymentResumeRequest resumeReq = new MemberPaymentResumeRequest();
        resumeReq.setOrderNo(created.getOrderNo());
        MemberPaymentCreateVO resumed = creemService.resumePayment(resumeReq, loginUser());
        assertEquals(created.getOrderNo(), resumed.getOrderNo());

        // 1) Invalid webhook signature -> rejected (HTTP 400 in controller)
        CreemPaymentController controller = new CreemPaymentController();
        ReflectionTestUtils.setField(controller, "creemMemberPaymentService", creemService);
        byte[] validPayload = ("{\"id\":\"evt_1\",\"eventType\":\"checkout.completed\",\"object\":{"
                + "\"id\":\"ch_live_001\",\"status\":\"completed\","
                + "\"product_id\":\"" + creemProperties.getLifetimeProductId() + "\","
                + "\"metadata\":{\"orderNo\":\"" + created.getOrderNo() + "\"}}}")
                .getBytes(StandardCharsets.UTF_8);

        ResponseEntity<?> badSigResp = controller.handleWebhook(validPayload, "deadbeef");
        assertEquals(HttpStatus.BAD_REQUEST, badSigResp.getStatusCode());
        assertEquals("normal", userMapper.selectById(42L).getMemberLevel());

        // 2) Product tampering (paying $9 month product for a $79 lifetime order) -> rejected!
        byte[] tamperedProductPayload = ("{\"id\":\"evt_2\",\"eventType\":\"checkout.completed\",\"object\":{"
                + "\"id\":\"ch_live_001\",\"status\":\"completed\","
                + "\"product_id\":\"" + creemProperties.getMonthProductId() + "\","
                + "\"metadata\":{\"orderNo\":\"" + created.getOrderNo() + "\"}}}")
                .getBytes(StandardCharsets.UTF_8);
        assertFalse(creemService.processWebhook(tamperedProductPayload,
                signHmacSha256(tamperedProductPayload, TEST_WEBHOOK_SECRET)));
        assertEquals("normal", userMapper.selectById(42L).getMemberLevel());

        // 3) Valid signed webhook -> activates lifetime membership & marks order completed
        String validSig = signHmacSha256(validPayload, TEST_WEBHOOK_SECRET);
        ResponseEntity<?> okResp = controller.handleWebhook(validPayload, validSig);
        assertEquals(HttpStatus.OK, okResp.getStatusCode());

        User activated = userMapper.selectById(42L);
        assertEquals("member", activated.getMemberLevel());
        assertEquals("lifetime", activated.getMemberPlanType());
        assertNull(activated.getMemberExpireTime());

        // 4) Duplicate webhook delivery is strictly idempotent
        assertTrue(creemService.processWebhook(validPayload, validSig));
        assertEquals("completed", memberOrderMapper.selectByOrderNoForUpdate(created.getOrderNo()).getOrderStatus());
    }

    @Test
    void statusPollingReconcilesPaidOrderBeforeWebhookArrives() {
        when(gateway.createCheckout(any())).thenReturn(
                new CreemCheckoutSession("ch_poll_99", "https://checkout.creem.io/ch_poll_99"));

        MemberPaymentCreateRequest req = new MemberPaymentCreateRequest();
        req.setPlanType("month");
        req.setPaymentChannel("creem");
        req.setRequestId("req_poll_99");
        MemberPaymentCreateVO created = creemService.createPayment(req, loginUser());

        CreemCheckoutQueryResult queryPaid = new CreemCheckoutQueryResult();
        queryPaid.setRequestSuccess(true);
        queryPaid.setPaid(true);
        queryPaid.setCheckoutId("ch_poll_99");
        queryPaid.setProductId(creemProperties.getMonthProductId());
        queryPaid.setOrderNo(created.getOrderNo());
        when(gateway.queryCheckout("ch_poll_99")).thenReturn(queryPaid);

        MemberPaymentStatusVO statusVO = creemService.getPaymentStatus(created.getOrderNo(), loginUser());
        assertEquals("completed", statusVO.getOrderStatus());
        assertTrue(statusVO.isMemberActive());
        assertEquals("month", statusVO.getMemberPlanType());
        assertNotNull(statusVO.getMemberExpireTime());

        // Signed resultToken endpoint allows return page status lookup while rejecting tampered tokens
        CreemMemberPaymentServiceImpl impl = org.springframework.test.util.AopTestUtils.getTargetObject(creemService);
        String validToken = impl.createResultToken(created.getOrderNo());
        CreemPaymentController controller = new CreemPaymentController();
        ReflectionTestUtils.setField(controller, "creemMemberPaymentService", creemService);
        assertEquals("completed", controller.getPaymentResultStatus(created.getOrderNo(), validToken).getData().getOrderStatus());
        assertThrows(BusinessException.class,
                () -> controller.getPaymentResultStatus(created.getOrderNo(), validToken + "tampered"));
    }
}

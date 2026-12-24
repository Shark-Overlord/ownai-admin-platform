package com.yupi.springbootinit.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.yupi.springbootinit.mapper.ArtworkMapper;
import com.yupi.springbootinit.mapper.ArtworkOrderMapper;
import com.yupi.springbootinit.mapper.ImageGenerationMessageMapper;
import com.yupi.springbootinit.mapper.MemberOrderMapper;
import com.yupi.springbootinit.mapper.PointRecordMapper;
import com.yupi.springbootinit.mapper.PromptAssetFavoriteMapper;
import com.yupi.springbootinit.mapper.PromptAssetImportBatchMapper;
import com.yupi.springbootinit.mapper.PromptAssetMapper;
import com.yupi.springbootinit.mapper.UserMapper;
import com.yupi.springbootinit.model.entity.ArtworkOrder;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.enums.MemberOrderTypeEnum;
import com.yupi.springbootinit.model.enums.OrderStatusEnum;
import com.yupi.springbootinit.model.vo.analytics.SiteAnalyticsOverviewVO;
import com.yupi.springbootinit.model.vo.dashboard.DashboardOverviewVO;
import com.yupi.springbootinit.service.SiteAnalyticsService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class DashboardServiceImplTest {

    private DashboardServiceImpl service;
    private ArtworkOrderMapper artworkOrderMapper;
    private MemberOrderMapper memberOrderMapper;

    @BeforeEach
    void setUp() {
        service = new DashboardServiceImpl();

        UserMapper userMapper = mock(UserMapper.class);
        ArtworkMapper artworkMapper = mock(ArtworkMapper.class);
        PromptAssetMapper promptAssetMapper = mock(PromptAssetMapper.class);
        PromptAssetFavoriteMapper promptAssetFavoriteMapper = mock(PromptAssetFavoriteMapper.class);
        artworkOrderMapper = mock(ArtworkOrderMapper.class);
        memberOrderMapper = mock(MemberOrderMapper.class);
        PointRecordMapper pointRecordMapper = mock(PointRecordMapper.class);
        ImageGenerationMessageMapper imageGenerationMessageMapper = mock(ImageGenerationMessageMapper.class);
        PromptAssetImportBatchMapper promptAssetImportBatchMapper = mock(PromptAssetImportBatchMapper.class);
        SiteAnalyticsService siteAnalyticsService = mock(SiteAnalyticsService.class);

        when(userMapper.selectCount(any())).thenReturn(0L);
        when(userMapper.selectObjs(any())).thenReturn(Collections.singletonList(0L));
        when(artworkMapper.selectCount(any())).thenReturn(0L);
        when(promptAssetMapper.selectCount(any())).thenReturn(0L);
        when(promptAssetFavoriteMapper.selectCount(any())).thenReturn(0L);
        when(pointRecordMapper.selectObjs(any())).thenReturn(Collections.singletonList(0L));
        when(imageGenerationMessageMapper.selectCount(any())).thenReturn(0L);
        when(imageGenerationMessageMapper.selectObjs(any())).thenReturn(Collections.singletonList(BigDecimal.ZERO));
        when(promptAssetImportBatchMapper.selectOne(any())).thenReturn(null);
        when(siteAnalyticsService.getTodayMetrics()).thenReturn(new SiteAnalyticsOverviewVO.MetricSummary());
        when(artworkOrderMapper.selectCount(any())).thenReturn(0L);
        when(memberOrderMapper.selectCount(any())).thenReturn(0L);

        ReflectionTestUtils.setField(service, "userMapper", userMapper);
        ReflectionTestUtils.setField(service, "artworkMapper", artworkMapper);
        ReflectionTestUtils.setField(service, "promptAssetMapper", promptAssetMapper);
        ReflectionTestUtils.setField(service, "promptAssetFavoriteMapper", promptAssetFavoriteMapper);
        ReflectionTestUtils.setField(service, "artworkOrderMapper", artworkOrderMapper);
        ReflectionTestUtils.setField(service, "memberOrderMapper", memberOrderMapper);
        ReflectionTestUtils.setField(service, "pointRecordMapper", pointRecordMapper);
        ReflectionTestUtils.setField(service, "imageGenerationMessageMapper", imageGenerationMessageMapper);
        ReflectionTestUtils.setField(service, "promptAssetImportBatchMapper", promptAssetImportBatchMapper);
        ReflectionTestUtils.setField(service, "siteAnalyticsService", siteAnalyticsService);
    }

    @Test
    void buildCommerceStatsExcludesCancelledPendingAndAdminGrantAndAccumulatesHistory() {
        ZoneId zoneId = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(zoneId);
        LocalDate threeDaysAgo = today.minusDays(3);
        LocalDate oneDayAgo = today.minusDays(1);

        MemberOrder lifetimePast = memberOrder(
                "completed", "cash", "lifetime", "CNY", new BigDecimal("298.00"), dateAtNoon(threeDaysAgo, zoneId));
        MemberOrder yearYesterday = memberOrder(
                "completed", "cash", "year", "CNY", new BigDecimal("128.00"), dateAtNoon(oneDayAgo, zoneId));
        MemberOrder monthToday = memberOrder(
                "completed", "cash", "month", "CNY", new BigDecimal("29.00"), dateAtNoon(today, zoneId));
        MemberOrder usdToday = memberOrder(
                "completed", "cash", "month", "USD", new BigDecimal("9.00"), dateAtNoon(today, zoneId));

        // Must be ignored even if accidentally returned by mapper
        MemberOrder cancelledToday = memberOrder(
                "cancelled", "cash", "lifetime", "CNY", new BigDecimal("298.00"), dateAtNoon(today, zoneId));
        MemberOrder pendingToday = memberOrder(
                "pending", "cash", "year", "CNY", new BigDecimal("128.00"), dateAtNoon(today, zoneId));
        MemberOrder adminGrantToday = memberOrder(
                "completed", MemberOrderTypeEnum.ADMIN_GRANT.getValue(), "lifetime", "CNY", BigDecimal.ZERO, dateAtNoon(today, zoneId));

        ArtworkOrder paidArtworkPast = new ArtworkOrder();
        paidArtworkPast.setOrderStatus(OrderStatusEnum.PAID.getValue());
        paidArtworkPast.setOrderAmount(new BigDecimal("19.00"));
        paidArtworkPast.setPayTime(dateAtNoon(oneDayAgo, zoneId));

        ArtworkOrder cancelledArtworkToday = new ArtworkOrder();
        cancelledArtworkToday.setOrderStatus(OrderStatusEnum.CANCELLED.getValue());
        cancelledArtworkToday.setOrderAmount(new BigDecimal("99.00"));
        cancelledArtworkToday.setCreateTime(dateAtNoon(today, zoneId));

        when(memberOrderMapper.selectList(any())).thenReturn(Arrays.asList(
                lifetimePast, yearYesterday, monthToday, usdToday, cancelledToday, pendingToday, adminGrantToday));
        when(artworkOrderMapper.selectList(any())).thenReturn(Arrays.asList(paidArtworkPast, cancelledArtworkToday));

        DashboardOverviewVO overview = service.getAdminOverview();
        DashboardOverviewVO.CommerceStats commerce = overview.getCommerce();

        // Today: only paid monthToday (CNY 29) + usdToday (USD 9), zero cancelled/pending/adminGrant
        assertEquals(0L, commerce.getTodayArtworkOrders());
        assertEquals(2L, commerce.getTodayMemberOrders());
        assertEquals(2L, commerce.getTodayPaidOrders());
        assertEquals(new BigDecimal("29.00"), commerce.getTodayOrderAmount());
        assertEquals(new BigDecimal("9.00"), commerce.getTodayOrderAmountUsd());

        // All-time paid totals: 298 + 128 + 29 + 19 = 474.00 CNY (4 CNY orders) + 9.00 USD (1 USD order) = 5 paid orders
        assertEquals(5L, commerce.getTotalPaidOrders());
        assertEquals(new BigDecimal("474.00"), commerce.getTotalRevenueCny());
        assertEquals(new BigDecimal("9.00"), commerce.getTotalRevenueUsd());
        assertEquals(new BigDecimal("118.50"), commerce.getAvgOrderAmountCny());

        // Continuous cumulative trend across 4 days (threeDaysAgo .. today)
        List<DashboardOverviewVO.DailyRevenuePoint> trend = commerce.getRevenueTrend();
        assertEquals(4, trend.size());
        assertEquals(threeDaysAgo.toString(), trend.get(0).getDate());
        assertEquals(new BigDecimal("298.00"), trend.get(0).getDailyRevenueCny());
        assertEquals(new BigDecimal("298.00"), trend.get(0).getCumulativeRevenueCny());
        assertEquals(1L, trend.get(0).getCumulativePaidOrders());

        // Day with zero orders keeps cumulative revenue flat at 298.00
        assertEquals(new BigDecimal("0.00"), trend.get(1).getDailyRevenueCny());
        assertEquals(new BigDecimal("298.00"), trend.get(1).getCumulativeRevenueCny());
        assertEquals(1L, trend.get(1).getCumulativePaidOrders());

        // Yesterday: +128 + 19 = 147 -> cumulative 445.00
        assertEquals(new BigDecimal("147.00"), trend.get(2).getDailyRevenueCny());
        assertEquals(new BigDecimal("445.00"), trend.get(2).getCumulativeRevenueCny());
        assertEquals(3L, trend.get(2).getCumulativePaidOrders());

        // Today: +29 CNY, +9 USD -> cumulative 474.00 CNY, 9.00 USD, 5 orders
        assertEquals(today.toString(), trend.get(3).getDate());
        assertEquals(new BigDecimal("29.00"), trend.get(3).getDailyRevenueCny());
        assertEquals(new BigDecimal("474.00"), trend.get(3).getCumulativeRevenueCny());
        assertEquals(new BigDecimal("9.00"), trend.get(3).getCumulativeRevenueUsd());
        assertEquals(5L, trend.get(3).getCumulativePaidOrders());

        // Plan breakdown sorted by CNY revenue desc: lifetime (298) first
        assertEquals("lifetime", commerce.getPlanBreakdown().get(0).getKey());
        assertEquals(new BigDecimal("298.00"), commerce.getPlanBreakdown().get(0).getRevenueCny());
    }

    @Test
    void buildCommerceStatsHandlesEmptyOrdersSafely() {
        when(memberOrderMapper.selectList(any())).thenReturn(Collections.emptyList());
        when(artworkOrderMapper.selectList(any())).thenReturn(Collections.emptyList());

        DashboardOverviewVO.CommerceStats commerce = service.getAdminOverview().getCommerce();
        assertEquals(0L, commerce.getTotalPaidOrders());
        assertEquals(new BigDecimal("0.00"), commerce.getTotalRevenueCny());
        assertEquals(new BigDecimal("0.00"), commerce.getAvgOrderAmountCny());
        assertTrue(commerce.getRevenueTrend().isEmpty());
        assertTrue(commerce.getPlanBreakdown().isEmpty());
    }

    private MemberOrder memberOrder(String status, String orderType, String planType, String currency,
                                    BigDecimal amount, Date payTime) {
        MemberOrder order = new MemberOrder();
        order.setOrderStatus(status);
        order.setOrderType(orderType);
        order.setPlanType(planType);
        order.setCurrency(currency);
        order.setOrderAmount(amount);
        order.setPayTime(payTime);
        order.setCreateTime(payTime);
        return order;
    }

    private Date dateAtNoon(LocalDate date, ZoneId zoneId) {
        return Date.from(date.atTime(12, 0).atZone(zoneId).toInstant());
    }
}

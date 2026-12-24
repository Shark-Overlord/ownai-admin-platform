package com.yupi.springbootinit.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.yupi.springbootinit.mapper.ArtworkMapper;
import com.yupi.springbootinit.mapper.ArtworkOrderMapper;
import com.yupi.springbootinit.mapper.ImageGenerationMessageMapper;
import com.yupi.springbootinit.mapper.MemberOrderMapper;
import com.yupi.springbootinit.mapper.PointRecordMapper;
import com.yupi.springbootinit.mapper.PromptAssetFavoriteMapper;
import com.yupi.springbootinit.mapper.PromptAssetImportBatchMapper;
import com.yupi.springbootinit.mapper.PromptAssetMapper;
import com.yupi.springbootinit.mapper.UserMapper;
import com.yupi.springbootinit.model.entity.Artwork;
import com.yupi.springbootinit.model.entity.ArtworkOrder;
import com.yupi.springbootinit.model.entity.ImageGenerationMessage;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.entity.PointRecord;
import com.yupi.springbootinit.model.entity.PromptAsset;
import com.yupi.springbootinit.model.entity.PromptAssetFavorite;
import com.yupi.springbootinit.model.entity.PromptAssetImportBatch;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.MemberLevelEnum;
import com.yupi.springbootinit.model.enums.MemberOrderTypeEnum;
import com.yupi.springbootinit.model.enums.OrderStatusEnum;
import com.yupi.springbootinit.model.vo.dashboard.DashboardOverviewVO;
import com.yupi.springbootinit.service.DashboardService;
import com.yupi.springbootinit.service.SiteAnalyticsService;
import jakarta.annotation.Resource;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class DashboardServiceImpl implements DashboardService {

    private static final String ROLE_ASSISTANT = "assistant";

    private static final String STATUS_PENDING = "pending";

    private static final String STATUS_RUNNING = "running";

    private static final String STATUS_SUCCESS = "success";

    private static final String STATUS_FAILED = "failed";

    private static final List<String> PAID_ORDER_STATUSES = Arrays.asList(
            OrderStatusEnum.PAID.getValue(),
            OrderStatusEnum.COMPLETED.getValue()
    );

    private static final int MAX_TREND_SPAN_DAYS = 1095;

    @Resource
    private UserMapper userMapper;

    @Resource
    private ArtworkMapper artworkMapper;

    @Resource
    private PromptAssetMapper promptAssetMapper;

    @Resource
    private PromptAssetFavoriteMapper promptAssetFavoriteMapper;

    @Resource
    private ArtworkOrderMapper artworkOrderMapper;

    @Resource
    private MemberOrderMapper memberOrderMapper;

    @Resource
    private PointRecordMapper pointRecordMapper;

    @Resource
    private ImageGenerationMessageMapper imageGenerationMessageMapper;

    @Resource
    private PromptAssetImportBatchMapper promptAssetImportBatchMapper;

    @Resource
    private SiteAnalyticsService siteAnalyticsService;

    @Value("${image.generation.pending-timeout-minutes:20}")
    private Integer pendingTimeoutMinutes;

    @Override
    public DashboardOverviewVO getAdminOverview() {
        ZoneId zoneId = ZoneId.systemDefault();
        LocalDate todayDate = LocalDate.now(zoneId);
        Date todayStart = Date.from(todayDate.atStartOfDay(zoneId).toInstant());
        Date tomorrowStart = Date.from(todayDate.plusDays(1).atStartOfDay(zoneId).toInstant());

        DashboardOverviewVO overview = new DashboardOverviewVO();
        overview.setUser(buildUserStats(todayStart, tomorrowStart));
        overview.setContent(buildContentStats());
        overview.setCommerce(buildCommerceStats(todayDate, zoneId));
        overview.setPoint(buildPointStats(todayStart, tomorrowStart));
        overview.setImageGeneration(buildImageGenerationStats(todayStart, tomorrowStart));
        overview.setTraffic(buildTrafficStats());
        overview.setLatestImportBatch(buildLatestImportBatch());
        return overview;
    }

    private DashboardOverviewVO.TrafficStats buildTrafficStats() {
        com.yupi.springbootinit.model.vo.analytics.SiteAnalyticsOverviewVO.MetricSummary today =
                siteAnalyticsService.getTodayMetrics();
        DashboardOverviewVO.TrafficStats stats = new DashboardOverviewVO.TrafficStats();
        stats.setTodayPv(today.getPv());
        stats.setTodayUv(today.getUv());
        stats.setTodayDau(today.getDau());
        stats.setTodayLoggedInVisitors(today.getLoggedInVisitors());
        return stats;
    }

    private DashboardOverviewVO.UserStats buildUserStats(Date todayStart, Date tomorrowStart) {
        DashboardOverviewVO.UserStats stats = new DashboardOverviewVO.UserStats();
        stats.setTotal(userMapper.selectCount(new QueryWrapper<>()));
        stats.setTodayNew(userMapper.selectCount(new QueryWrapper<User>()
                .ge("createTime", todayStart)
                .lt("createTime", tomorrowStart)));
        stats.setMember(userMapper.selectCount(new QueryWrapper<User>()
                .eq("memberLevel", MemberLevelEnum.MEMBER.getValue())));
        stats.setMonth(userMapper.selectCount(new QueryWrapper<User>()
                .eq("memberLevel", MemberLevelEnum.MEMBER.getValue())
                .eq("memberPlanType", "month")));
        stats.setYear(userMapper.selectCount(new QueryWrapper<User>()
                .eq("memberLevel", MemberLevelEnum.MEMBER.getValue())
                .eq("memberPlanType", "year")));
        stats.setLifetime(userMapper.selectCount(new QueryWrapper<User>()
                .eq("memberLevel", MemberLevelEnum.MEMBER.getValue())
                .eq("memberPlanType", "lifetime")));
        return stats;
    }

    private DashboardOverviewVO.ContentStats buildContentStats() {
        DashboardOverviewVO.ContentStats stats = new DashboardOverviewVO.ContentStats();
        stats.setArtworkTotal(artworkMapper.selectCount(new QueryWrapper<Artwork>()));
        stats.setPromptAssetTotal(promptAssetMapper.selectCount(new QueryWrapper<PromptAsset>()));
        stats.setPromptAssetPublished(promptAssetMapper.selectCount(new QueryWrapper<PromptAsset>().eq("status", 1)));
        stats.setPromptAssetUnpublished(promptAssetMapper.selectCount(new QueryWrapper<PromptAsset>()
                .and(wrapper -> wrapper.ne("status", 1).or().isNull("status"))));
        stats.setPromptFavoriteTotal(promptAssetFavoriteMapper.selectCount(new QueryWrapper<PromptAssetFavorite>()
                .eq("isDelete", 0)));
        return stats;
    }

    /**
     * Strictly aggregates successfully paid & completed cash orders only
     * ({@code orderStatus IN ('paid', 'completed')} and {@code orderAmount > 0}, excluding free admin grants),
     * attributed by actual payment timestamp ({@code payTime -> finishTime -> createTime}).
     */
    private DashboardOverviewVO.CommerceStats buildCommerceStats(LocalDate todayDate, ZoneId zoneId) {
        DashboardOverviewVO.CommerceStats stats = new DashboardOverviewVO.CommerceStats();
        LocalDate monthStartDate = todayDate.withDayOfMonth(1);

        List<ArtworkOrder> paidArtworkOrders = safeList(artworkOrderMapper.selectList(
                new QueryWrapper<ArtworkOrder>()
                        .select("orderAmount", "orderType", "orderStatus", "payTime", "finishTime", "createTime")
                        .in("orderStatus", PAID_ORDER_STATUSES)
                        .gt("orderAmount", BigDecimal.ZERO)));

        List<MemberOrder> paidMemberOrders = safeList(memberOrderMapper.selectList(
                new QueryWrapper<MemberOrder>()
                        .select("orderAmount", "currency", "orderType", "planType", "orderStatus", "payTime", "finishTime", "createTime")
                        .in("orderStatus", PAID_ORDER_STATUSES)
                        .gt("orderAmount", BigDecimal.ZERO)
                        .and(w -> w.isNull("orderType")
                                .or()
                                .ne("orderType", MemberOrderTypeEnum.ADMIN_GRANT.getValue()))));

        long todayArtworkOrders = 0L;
        long todayMemberOrders = 0L;
        long todayPaidOrders = 0L;
        BigDecimal todayAmountCny = BigDecimal.ZERO;
        BigDecimal todayAmountUsd = BigDecimal.ZERO;

        long monthPaidOrders = 0L;
        BigDecimal monthRevenueCny = BigDecimal.ZERO;
        BigDecimal monthRevenueUsd = BigDecimal.ZERO;

        long totalPaidOrders = 0L;
        long totalCnyPaidOrders = 0L;
        BigDecimal totalRevenueCny = BigDecimal.ZERO;
        BigDecimal totalRevenueUsd = BigDecimal.ZERO;

        TreeMap<LocalDate, DailyBucket> dailyBuckets = new TreeMap<>();
        Map<String, DashboardOverviewVO.RevenuePlanBreakdown> breakdownMap = new LinkedHashMap<>();

        for (ArtworkOrder order : paidArtworkOrders) {
            if (order == null || !isPaidRevenueOrder(order.getOrderStatus(), order.getOrderAmount(), order.getOrderType())) {
                continue;
            }
            BigDecimal amount = order.getOrderAmount();
            LocalDate orderDate = resolveEffectiveDate(order.getPayTime(), order.getFinishTime(), order.getCreateTime(), zoneId, todayDate);

            totalPaidOrders++;
            totalCnyPaidOrders++;
            totalRevenueCny = totalRevenueCny.add(amount);

            if (orderDate.equals(todayDate)) {
                todayArtworkOrders++;
                todayPaidOrders++;
                todayAmountCny = todayAmountCny.add(amount);
            }
            if (!orderDate.isBefore(monthStartDate) && !orderDate.isAfter(todayDate)) {
                monthPaidOrders++;
                monthRevenueCny = monthRevenueCny.add(amount);
            }

            DailyBucket bucket = dailyBuckets.computeIfAbsent(orderDate, d -> new DailyBucket());
            bucket.paidOrders++;
            bucket.revenueCny = bucket.revenueCny.add(amount);

            accumulateBreakdown(breakdownMap, "artwork", "作品订单", amount, false);
        }

        for (MemberOrder order : paidMemberOrders) {
            if (order == null || !isPaidRevenueOrder(order.getOrderStatus(), order.getOrderAmount(), order.getOrderType())) {
                continue;
            }
            BigDecimal amount = order.getOrderAmount();
            boolean isUsd = isUsdCurrency(order.getCurrency());
            LocalDate orderDate = resolveEffectiveDate(order.getPayTime(), order.getFinishTime(), order.getCreateTime(), zoneId, todayDate);

            totalPaidOrders++;
            if (isUsd) {
                totalRevenueUsd = totalRevenueUsd.add(amount);
            } else {
                totalCnyPaidOrders++;
                totalRevenueCny = totalRevenueCny.add(amount);
            }

            if (orderDate.equals(todayDate)) {
                todayPaidOrders++;
                if (!MemberOrderTypeEnum.POINT_RECHARGE.getValue().equalsIgnoreCase(StringUtils.trimToEmpty(order.getOrderType()))) {
                    todayMemberOrders++;
                }
                if (isUsd) {
                    todayAmountUsd = todayAmountUsd.add(amount);
                } else {
                    todayAmountCny = todayAmountCny.add(amount);
                }
            }
            if (!orderDate.isBefore(monthStartDate) && !orderDate.isAfter(todayDate)) {
                monthPaidOrders++;
                if (isUsd) {
                    monthRevenueUsd = monthRevenueUsd.add(amount);
                } else {
                    monthRevenueCny = monthRevenueCny.add(amount);
                }
            }

            DailyBucket bucket = dailyBuckets.computeIfAbsent(orderDate, d -> new DailyBucket());
            bucket.paidOrders++;
            if (isUsd) {
                bucket.revenueUsd = bucket.revenueUsd.add(amount);
            } else {
                bucket.revenueCny = bucket.revenueCny.add(amount);
            }

            String[] planMeta = resolveMemberPlanBreakdownKey(order.getOrderType(), order.getPlanType());
            accumulateBreakdown(breakdownMap, planMeta[0], planMeta[1], amount, isUsd);
        }

        stats.setTodayArtworkOrders(todayArtworkOrders);
        stats.setTodayMemberOrders(todayMemberOrders);
        stats.setTodayPaidOrders(todayPaidOrders);
        stats.setTodayOrderAmount(scaleMoney(todayAmountCny));
        stats.setTodayOrderAmountUsd(scaleMoney(todayAmountUsd));

        stats.setTotalPaidOrders(totalPaidOrders);
        stats.setTotalRevenueCny(scaleMoney(totalRevenueCny));
        stats.setTotalRevenueUsd(scaleMoney(totalRevenueUsd));
        stats.setMonthPaidOrders(monthPaidOrders);
        stats.setMonthRevenueCny(scaleMoney(monthRevenueCny));
        stats.setMonthRevenueUsd(scaleMoney(monthRevenueUsd));
        stats.setAvgOrderAmountCny(totalCnyPaidOrders > 0
                ? totalRevenueCny.divide(BigDecimal.valueOf(totalCnyPaidOrders), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));

        List<DashboardOverviewVO.RevenuePlanBreakdown> breakdownList = new ArrayList<>(breakdownMap.values());
        breakdownList.sort(Comparator.comparing(DashboardOverviewVO.RevenuePlanBreakdown::getRevenueCny).reversed());
        stats.setPlanBreakdown(breakdownList);
        stats.setRevenueTrend(buildCumulativeRevenueTrend(dailyBuckets, todayDate));

        long pendingArtworkOrders = artworkOrderMapper.selectCount(new QueryWrapper<ArtworkOrder>()
                .eq("orderStatus", OrderStatusEnum.PENDING.getValue()));
        long pendingMemberOrders = memberOrderMapper.selectCount(new QueryWrapper<MemberOrder>()
                .eq("orderStatus", OrderStatusEnum.PENDING.getValue()));
        stats.setPendingOrders(pendingArtworkOrders + pendingMemberOrders);
        return stats;
    }

    private List<DashboardOverviewVO.DailyRevenuePoint> buildCumulativeRevenueTrend(
            TreeMap<LocalDate, DailyBucket> dailyBuckets, LocalDate todayDate) {
        if (dailyBuckets.isEmpty()) {
            return Collections.emptyList();
        }
        LocalDate earliest = dailyBuckets.firstKey();
        LocalDate last = dailyBuckets.lastKey().isAfter(todayDate) ? dailyBuckets.lastKey() : todayDate;
        LocalDate minVisibleStart = last.minusDays(MAX_TREND_SPAN_DAYS - 1L);
        LocalDate startDate = earliest.isBefore(minVisibleStart) ? minVisibleStart : earliest;

        BigDecimal runningCny = BigDecimal.ZERO;
        BigDecimal runningUsd = BigDecimal.ZERO;
        long runningOrders = 0L;

        for (Map.Entry<LocalDate, DailyBucket> entry : dailyBuckets.headMap(startDate, false).entrySet()) {
            DailyBucket pre = entry.getValue();
            runningCny = runningCny.add(pre.revenueCny);
            runningUsd = runningUsd.add(pre.revenueUsd);
            runningOrders += pre.paidOrders;
        }

        List<DashboardOverviewVO.DailyRevenuePoint> points = new ArrayList<>();
        for (LocalDate cursor = startDate; !cursor.isAfter(last); cursor = cursor.plusDays(1)) {
            DailyBucket bucket = dailyBuckets.get(cursor);
            BigDecimal dailyCny = bucket != null ? bucket.revenueCny : BigDecimal.ZERO;
            BigDecimal dailyUsd = bucket != null ? bucket.revenueUsd : BigDecimal.ZERO;
            long dailyCount = bucket != null ? bucket.paidOrders : 0L;

            runningCny = runningCny.add(dailyCny);
            runningUsd = runningUsd.add(dailyUsd);
            runningOrders += dailyCount;

            DashboardOverviewVO.DailyRevenuePoint point = new DashboardOverviewVO.DailyRevenuePoint();
            point.setDate(cursor.toString());
            point.setDailyRevenueCny(scaleMoney(dailyCny));
            point.setCumulativeRevenueCny(scaleMoney(runningCny));
            point.setDailyRevenueUsd(scaleMoney(dailyUsd));
            point.setCumulativeRevenueUsd(scaleMoney(runningUsd));
            point.setPaidOrders(dailyCount);
            point.setCumulativePaidOrders(runningOrders);
            points.add(point);
        }
        return points;
    }

    private boolean isPaidRevenueOrder(String status, BigDecimal amount, String orderType) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        if (MemberOrderTypeEnum.ADMIN_GRANT.getValue().equalsIgnoreCase(StringUtils.trimToEmpty(orderType))) {
            return false;
        }
        String normalizedStatus = StringUtils.trimToEmpty(status).toLowerCase(Locale.ROOT);
        return PAID_ORDER_STATUSES.contains(normalizedStatus);
    }

    private boolean isUsdCurrency(String currency) {
        return "USD".equalsIgnoreCase(StringUtils.trimToEmpty(currency));
    }

    private LocalDate resolveEffectiveDate(Date payTime, Date finishTime, Date createTime, ZoneId zoneId, LocalDate fallbackDate) {
        Date effective = payTime != null ? payTime : (finishTime != null ? finishTime : createTime);
        if (effective == null) {
            return fallbackDate;
        }
        return effective.toInstant().atZone(zoneId).toLocalDate();
    }

    private String[] resolveMemberPlanBreakdownKey(String orderType, String planType) {
        if (MemberOrderTypeEnum.POINT_RECHARGE.getValue().equalsIgnoreCase(StringUtils.trimToEmpty(orderType))) {
            return new String[]{"point_recharge", "积分充值"};
        }
        String normalizedPlan = StringUtils.trimToEmpty(planType).toLowerCase(Locale.ROOT);
        if ("lifetime".equals(normalizedPlan)) {
            return new String[]{"lifetime", "永久会员"};
        }
        if ("year".equals(normalizedPlan)) {
            return new String[]{"year", "年费会员"};
        }
        if ("month".equals(normalizedPlan)) {
            return new String[]{"month", "月费会员"};
        }
        return new String[]{"other", "其他会员"};
    }

    private void accumulateBreakdown(Map<String, DashboardOverviewVO.RevenuePlanBreakdown> map,
                                     String key, String label, BigDecimal amount, boolean isUsd) {
        DashboardOverviewVO.RevenuePlanBreakdown item = map.computeIfAbsent(key, k -> {
            DashboardOverviewVO.RevenuePlanBreakdown vo = new DashboardOverviewVO.RevenuePlanBreakdown();
            vo.setKey(key);
            vo.setLabel(label);
            return vo;
        });
        item.setPaidOrders(item.getPaidOrders() + 1L);
        if (isUsd) {
            item.setRevenueUsd(scaleMoney(item.getRevenueUsd().add(amount)));
        } else {
            item.setRevenueCny(scaleMoney(item.getRevenueCny().add(amount)));
        }
    }

    private BigDecimal scaleMoney(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }

    private <T> List<T> safeList(List<T> list) {
        return list == null ? Collections.emptyList() : list;
    }

    private DashboardOverviewVO.PointStats buildPointStats(Date todayStart, Date tomorrowStart) {
        DashboardOverviewVO.PointStats stats = new DashboardOverviewVO.PointStats();
        Long granted = sumLong(pointRecordMapper,
                new QueryWrapper<PointRecord>().select("IFNULL(SUM(changeAmount), 0)")
                        .gt("changeAmount", 0)
                        .ge("createTime", todayStart)
                        .lt("createTime", tomorrowStart));
        Long deducted = sumLong(pointRecordMapper,
                new QueryWrapper<PointRecord>().select("IFNULL(SUM(ABS(changeAmount)), 0)")
                        .lt("changeAmount", 0)
                        .ge("createTime", todayStart)
                        .lt("createTime", tomorrowStart));
        Long totalBalance = sumLong(userMapper,
                new QueryWrapper<User>().select("IFNULL(SUM(pointBalance), 0)"));
        stats.setTodayGranted(granted);
        stats.setTodayDeducted(deducted);
        stats.setTotalBalance(totalBalance);
        return stats;
    }

    private DashboardOverviewVO.ImageGenerationStats buildImageGenerationStats(Date todayStart, Date tomorrowStart) {
        DashboardOverviewVO.ImageGenerationStats stats = new DashboardOverviewVO.ImageGenerationStats();
        stats.setTodayTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery()
                .ge("createTime", todayStart)
                .lt("createTime", tomorrowStart)));
        stats.setPendingTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery().eq("status", STATUS_PENDING)));
        stats.setRunningTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery().eq("status", STATUS_RUNNING)));
        stats.setSuccessTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery().eq("status", STATUS_SUCCESS)));
        stats.setFailedTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery().eq("status", STATUS_FAILED)));
        Date timeoutTime = new Date(System.currentTimeMillis() - getPendingTimeoutMinutes() * 60L * 1000L);
        stats.setTimeoutPendingTasks(imageGenerationMessageMapper.selectCount(buildTaskQuery()
                .eq("status", STATUS_PENDING)
                .le("createTime", timeoutTime)));
        stats.setTodayPointCost(sumLong(imageGenerationMessageMapper,
                buildTaskQuery().select("IFNULL(SUM(pointCost), 0)")
                        .ge("createTime", todayStart)
                        .lt("createTime", tomorrowStart)));
        stats.setTodayApiCostCny(sumBigDecimal(imageGenerationMessageMapper,
                buildTaskQuery().select("IFNULL(SUM(apiCostCny), 0)")
                        .ge("createTime", todayStart)
                        .lt("createTime", tomorrowStart)));
        stats.setTodayManualCostCny(sumBigDecimal(imageGenerationMessageMapper,
                buildTaskQuery().select("IFNULL(SUM(manualCostCny), 0)")
                        .ge("createTime", todayStart)
                        .lt("createTime", tomorrowStart)));
        return stats;
    }

    private DashboardOverviewVO.LatestImportBatch buildLatestImportBatch() {
        PromptAssetImportBatch batch = promptAssetImportBatchMapper.selectOne(new QueryWrapper<PromptAssetImportBatch>()
                .orderByDesc("id")
                .last("LIMIT 1"));
        if (batch == null) {
            return null;
        }
        DashboardOverviewVO.LatestImportBatch vo = new DashboardOverviewVO.LatestImportBatch();
        BeanUtils.copyProperties(batch, vo);
        return vo;
    }

    private QueryWrapper<ImageGenerationMessage> buildTaskQuery() {
        return new QueryWrapper<ImageGenerationMessage>()
                .eq("role", ROLE_ASSISTANT)
                .isNotNull("taskId");
    }

    private int getPendingTimeoutMinutes() {
        return pendingTimeoutMinutes == null || pendingTimeoutMinutes <= 0 ? 20 : pendingTimeoutMinutes;
    }

    private <T> Long sumLong(BaseMapper<T> mapper, QueryWrapper<T> queryWrapper) {
        Object value = mapper.selectObjs(queryWrapper).stream().findFirst().orElse(null);
        if (value == null) {
            return 0L;
        }
        if (value instanceof Number) {
            return ((Number) value).longValue();
        }
        return Long.parseLong(String.valueOf(value));
    }

    private <T> BigDecimal sumBigDecimal(BaseMapper<T> mapper, QueryWrapper<T> queryWrapper) {
        Object value = mapper.selectObjs(queryWrapper).stream().findFirst().orElse(null);
        if (value == null) {
            return BigDecimal.ZERO;
        }
        if (value instanceof BigDecimal) {
            return (BigDecimal) value;
        }
        if (value instanceof Number) {
            return BigDecimal.valueOf(((Number) value).doubleValue());
        }
        return new BigDecimal(String.valueOf(value));
    }

    private static class DailyBucket {
        long paidOrders = 0L;
        BigDecimal revenueCny = BigDecimal.ZERO;
        BigDecimal revenueUsd = BigDecimal.ZERO;
    }
}

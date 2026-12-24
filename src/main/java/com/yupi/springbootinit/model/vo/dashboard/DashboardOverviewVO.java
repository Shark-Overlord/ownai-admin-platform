package com.yupi.springbootinit.model.vo.dashboard;

import java.io.Serializable;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import lombok.Data;

@Data
public class DashboardOverviewVO implements Serializable {

    private UserStats user = new UserStats();

    private ContentStats content = new ContentStats();

    private CommerceStats commerce = new CommerceStats();

    private PointStats point = new PointStats();

    private ImageGenerationStats imageGeneration = new ImageGenerationStats();

    private TrafficStats traffic = new TrafficStats();

    private LatestImportBatch latestImportBatch;

    @Data
    public static class UserStats implements Serializable {

        private Long total = 0L;

        private Long todayNew = 0L;

        private Long member = 0L;

        private Long month = 0L;

        private Long year = 0L;

        private Long lifetime = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class ContentStats implements Serializable {

        private Long artworkTotal = 0L;

        private Long promptAssetTotal = 0L;

        private Long promptAssetPublished = 0L;

        private Long promptAssetUnpublished = 0L;

        private Long promptFavoriteTotal = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class CommerceStats implements Serializable {

        private Long todayArtworkOrders = 0L;

        private Long todayMemberOrders = 0L;

        private Long todayPaidOrders = 0L;

        private BigDecimal todayOrderAmount = BigDecimal.ZERO;

        private BigDecimal todayOrderAmountUsd = BigDecimal.ZERO;

        private Long pendingOrders = 0L;

        private Long totalPaidOrders = 0L;

        private BigDecimal totalRevenueCny = BigDecimal.ZERO;

        private BigDecimal totalRevenueUsd = BigDecimal.ZERO;

        private Long monthPaidOrders = 0L;

        private BigDecimal monthRevenueCny = BigDecimal.ZERO;

        private BigDecimal monthRevenueUsd = BigDecimal.ZERO;

        private BigDecimal avgOrderAmountCny = BigDecimal.ZERO;

        private List<RevenuePlanBreakdown> planBreakdown = new ArrayList<>();

        private List<DailyRevenuePoint> revenueTrend = new ArrayList<>();

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class RevenuePlanBreakdown implements Serializable {

        private String key;

        private String label;

        private Long paidOrders = 0L;

        private BigDecimal revenueCny = BigDecimal.ZERO;

        private BigDecimal revenueUsd = BigDecimal.ZERO;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class DailyRevenuePoint implements Serializable {

        private String date;

        private BigDecimal dailyRevenueCny = BigDecimal.ZERO;

        private BigDecimal cumulativeRevenueCny = BigDecimal.ZERO;

        private BigDecimal dailyRevenueUsd = BigDecimal.ZERO;

        private BigDecimal cumulativeRevenueUsd = BigDecimal.ZERO;

        private Long paidOrders = 0L;

        private Long cumulativePaidOrders = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class PointStats implements Serializable {

        private Long todayGranted = 0L;

        private Long todayDeducted = 0L;

        private Long totalBalance = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class ImageGenerationStats implements Serializable {

        private Long todayTasks = 0L;

        private Long pendingTasks = 0L;

        private Long runningTasks = 0L;

        private Long successTasks = 0L;

        private Long failedTasks = 0L;

        private Long timeoutPendingTasks = 0L;

        private Long todayPointCost = 0L;

        private BigDecimal todayApiCostCny = BigDecimal.ZERO;

        private BigDecimal todayManualCostCny = BigDecimal.ZERO;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class TrafficStats implements Serializable {

        private Long todayPv = 0L;

        private Long todayUv = 0L;

        private Long todayDau = 0L;

        private Long todayLoggedInVisitors = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class LatestImportBatch implements Serializable {

        private Long id;

        private String status;

        private Integer totalCount;

        private Integer insertCount;

        private Integer updateCount;

        private Integer errorCount;

        private Date startedAt;

        private Date finishedAt;

        private static final long serialVersionUID = 1L;
    }

    private static final long serialVersionUID = 1L;
}

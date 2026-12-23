package com.yupi.springbootinit.model.vo.analytics;

import java.io.Serializable;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Data;

@Data
public class SiteAnalyticsOverviewVO implements Serializable {

    private LocalDate startDate;

    private LocalDate endDate;

    private MetricSummary summary = new MetricSummary();

    private MetricSummary today = new MetricSummary();

    private MetricSummary yesterday = new MetricSummary();

    private List<DailyMetric> dailyTrend = new ArrayList<>();

    private List<DimensionMetric> topPages = new ArrayList<>();

    private List<DimensionMetric> topSources = new ArrayList<>();

    private List<DimensionMetric> deviceDistribution = new ArrayList<>();

    private List<DimensionMetric> countryDistribution = new ArrayList<>();

    private List<DimensionMetric> chinaProvinceDistribution = new ArrayList<>();

    private List<DimensionMetric> topCities = new ArrayList<>();

    private TutorialContentSummary tutorialContentSummary = new TutorialContentSummary();

    private List<TutorialBookMetric> tutorialBooks = new ArrayList<>();

    private List<TutorialPostMetric> tutorialPosts = new ArrayList<>();

    private ConversionFunnel conversionFunnel = new ConversionFunnel();

    @Data
    public static class MetricSummary implements Serializable {

        private Long pv = 0L;

        private Long uv = 0L;

        private Long dau = 0L;

        private Long loggedInVisitors = 0L;

        private Double pvChangeRate = 0D;

        private Double uvChangeRate = 0D;

        private Double dauChangeRate = 0D;

        private Double loggedInVisitorsChangeRate = 0D;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class DailyMetric implements Serializable {

        private LocalDate date;

        private Long pv = 0L;

        private Long uv = 0L;

        private Long dau = 0L;

        private Long loggedInVisitors = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class DimensionMetric implements Serializable {

        private String name;

        private Long pv = 0L;

        private Long uv = 0L;

        private Long dau = 0L;

        private Double percentage = 0D;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class TutorialContentSummary implements Serializable {

        private Long bookCount = 0L;

        private Long postCount = 0L;

        private Long effectiveReadCount = 0L;

        private Long uniqueReaderCount = 0L;

        private Long bookFavoriteCount = 0L;

        private Long postFavoriteCount = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class TutorialBookMetric implements Serializable {

        private Long id;

        private String title;

        private String slug;

        private Integer memberOnly;

        private Long chapterCount = 0L;

        private Long postCount = 0L;

        private Long effectiveReadCount = 0L;

        private Long uniqueReaderCount = 0L;

        private Long favoriteCount = 0L;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class TutorialPostMetric implements Serializable {

        private Long id;

        private String title;

        private String slug;

        private Integer memberOnly;

        private Long effectiveReadCount = 0L;

        private Long uniqueReaderCount = 0L;

        private Long favoriteCount = 0L;

        private Long bookId;

        private String bookTitle;

        private Long chapterId;

        private String chapterTitle;

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class ConversionFunnel implements Serializable {

        private Long visitors = 0L;

        private Long registrations = 0L;

        private Long payingUsers = 0L;

        private Long paidOrders = 0L;

        private Double paidRevenueCny = 0D;

        private Double paidRevenueUsd = 0D;

        private Double registerRate = 0D;

        private Double paymentRateFromRegister = 0D;

        private List<FunnelBreakdownMetric> byCountry = new ArrayList<>();

        private List<FunnelBreakdownMetric> byLandingPath = new ArrayList<>();

        private List<FunnelBreakdownMetric> bySource = new ArrayList<>();

        private static final long serialVersionUID = 1L;
    }

    @Data
    public static class FunnelBreakdownMetric implements Serializable {

        private String name;

        private Long visitors = 0L;

        private Long registrations = 0L;

        private Long payingUsers = 0L;

        private Long paidOrders = 0L;

        private Double paidRevenueCny = 0D;

        private Double paidRevenueUsd = 0D;

        private Double registerRate = 0D;

        private Double paymentRate = 0D;

        private static final long serialVersionUID = 1L;
    }

    private static final long serialVersionUID = 1L;
}

package com.yupi.springbootinit.service.impl;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.dto.analytics.PageViewTrackRequest;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.analytics.SiteAnalyticsOverviewVO;
import com.yupi.springbootinit.service.SiteAnalyticsService;
import com.yupi.springbootinit.service.support.IpGeoLocationService;
import com.yupi.springbootinit.utils.AnalyticsBotDetector;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SiteAnalyticsServiceImpl implements SiteAnalyticsService {

    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Shanghai");

    private static final Pattern VISITOR_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{16,128}$");

    private static final long DEDUP_WINDOW_MILLIS = 5_000L;

    private static final long RATE_LIMIT_WINDOW_MILLIS = 60_000L;

    private static final int MAX_VISITOR_EVENTS_PER_MINUTE = 60;

    private static final int EVENT_RETENTION_DAYS = 90;

    private static final int MAX_REPORT_DAYS = 366;

    private static final String PAGE_DIMENSION_EXPRESSION =
            "CASE "
                    + "WHEN pagePath LIKE '/#/prompts/%' OR pagePath LIKE '/prompts/%' THEN '/#/prompts/:id' "
                    + "WHEN pagePath LIKE '/#/artwork/deconstruction/%' OR pagePath LIKE '/artwork/deconstruction/%' THEN '/#/artwork/deconstruction/:id' "
                    + "ELSE pagePath END";

    private final JdbcTemplate jdbcTemplate;

    private final IpGeoLocationService ipGeoLocationService;

    @Value("${site.analytics.hash-secret:ownai-site-analytics-local}")
    private String hashSecret;

    public SiteAnalyticsServiceImpl(JdbcTemplate jdbcTemplate) {
        this(jdbcTemplate, null);
    }

    @Autowired
    public SiteAnalyticsServiceImpl(JdbcTemplate jdbcTemplate,
            @Autowired(required = false) IpGeoLocationService ipGeoLocationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.ipGeoLocationService = ipGeoLocationService;
    }

    @Override
    public boolean trackPageView(PageViewTrackRequest request, User loginUser, String userAgent) {
        return trackPageView(request, loginUser, userAgent, null);
    }

    @Override
    public boolean trackPageView(PageViewTrackRequest request, User loginUser, String userAgent, String clientIp) {
        if (request == null || StringUtils.isBlank(request.getVisitorId())
                || !VISITOR_ID_PATTERN.matcher(request.getVisitorId().trim()).matches()) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid visitorId");
        }
        if (AnalyticsBotDetector.isBotUserAgent(userAgent)) {
            return false;
        }
        String pagePath = normalizePagePath(request.getPagePath());
        String visitorHash = hashVisitorId(request.getVisitorId().trim());
        Long userId = loginUser == null ? null : loginUser.getId();
        Timestamp now = new Timestamp(System.currentTimeMillis());
        Timestamp dedupStart = new Timestamp(now.getTime() - DEDUP_WINDOW_MILLIS);
        Timestamp rateLimitStart = new Timestamp(now.getTime() - RATE_LIMIT_WINDOW_MILLIS);
        Integer recentEventCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(1) FROM site_visit_event WHERE visitorHash = ? AND eventTime >= ?",
                Integer.class, visitorHash, rateLimitStart);
        if (recentEventCount != null && recentEventCount >= MAX_VISITOR_EVENTS_PER_MINUTE) {
            return false;
        }
        Integer duplicateCount;
        if (userId == null) {
            duplicateCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(1) FROM site_visit_event WHERE visitorHash = ? AND pagePath = ? "
                            + "AND userId IS NULL AND eventTime >= ?",
                    Integer.class, visitorHash, pagePath, dedupStart);
        } else {
            duplicateCount = jdbcTemplate.queryForObject(
                    "SELECT COUNT(1) FROM site_visit_event WHERE visitorHash = ? AND pagePath = ? "
                            + "AND userId = ? AND eventTime >= ?",
                    Integer.class, visitorHash, pagePath, userId, dedupStart);
        }
        if (duplicateCount != null && duplicateCount > 0) {
            return false;
        }

        String referrerDomain = normalizeReferrerDomain(request.getReferrer());
        String utmSource = normalizeText(request.getUtmSource(), 100);
        String utmMedium = normalizeText(request.getUtmMedium(), 100);
        String utmCampaign = normalizeText(request.getUtmCampaign(), 150);
        String sourceName = StringUtils.defaultIfBlank(utmSource,
                StringUtils.defaultIfBlank(referrerDomain, "direct"));
        String deviceType = resolveDeviceType(userAgent);
        String browserName = resolveBrowserName(userAgent);
        IpGeoLocationService.GeoLocation geo = ipGeoLocationService != null
                ? ipGeoLocationService.resolve(clientIp)
                : IpGeoLocationService.GeoLocation.UNKNOWN;

        jdbcTemplate.update("INSERT INTO site_visit_event "
                        + "(id, visitorHash, userId, pagePath, sourceName, referrerDomain, utmSource, utmMedium, "
                        + "utmCampaign, deviceType, browserName, countryName, provinceName, cityName, eventTime, createTime) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                IdWorker.getId(), visitorHash, userId, pagePath, sourceName, referrerDomain, utmSource,
                utmMedium, utmCampaign, deviceType, browserName,
                geo.getCountry(), geo.getProvince(), geo.getCity(), now, now);
        return true;
    }

    @Override
    public SiteAnalyticsOverviewVO getOverview(LocalDate requestedStartDate, LocalDate requestedEndDate) {
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        LocalDate endDate = requestedEndDate == null || requestedEndDate.isAfter(today) ? today : requestedEndDate;
        LocalDate startDate = requestedStartDate == null ? endDate.minusDays(6) : requestedStartDate;
        if (startDate.isAfter(endDate)) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "startDate must not be after endDate");
        }
        long rangeDays = java.time.temporal.ChronoUnit.DAYS.between(startDate, endDate) + 1;
        if (rangeDays > MAX_REPORT_DAYS) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Date range cannot exceed 366 days");
        }

        Map<LocalDate, SiteAnalyticsOverviewVO.DailyMetric> dailyMetrics = queryDailyMetrics(startDate, endDate);
        SiteAnalyticsOverviewVO.MetricSummary summary = queryRangeSummary(startDate, endDate);
        LocalDate previousEnd = startDate.minusDays(1);
        LocalDate previousStart = previousEnd.minusDays(rangeDays - 1);
        SiteAnalyticsOverviewVO.MetricSummary previousSummary = queryRangeSummary(previousStart, previousEnd);
        applyChangeRates(summary, previousSummary);

        SiteAnalyticsOverviewVO overview = new SiteAnalyticsOverviewVO();
        overview.setStartDate(startDate);
        overview.setEndDate(endDate);
        overview.setSummary(summary);
        SiteAnalyticsOverviewVO.MetricSummary todaySummary = queryRangeSummary(today, today);
        SiteAnalyticsOverviewVO.MetricSummary yesterdaySummary = queryRangeSummary(today.minusDays(1), today.minusDays(1));
        applyChangeRates(todaySummary, yesterdaySummary);
        overview.setToday(todaySummary);
        overview.setYesterday(yesterdaySummary);
        overview.setDailyTrend(new ArrayList<>(dailyMetrics.values()));
        overview.setTopPages(queryDimensions("page", startDate, endDate, 10));
        overview.setTopSources(queryDimensions("source", startDate, endDate, 10));
        overview.setDeviceDistribution(queryDimensions("device", startDate, endDate, 20));
        overview.setCountryDistribution(queryDimensions("country", startDate, endDate, 200));
        overview.setChinaProvinceDistribution(queryDimensions("china_province", startDate, endDate, 50));
        overview.setTopCities(queryDimensions("city", startDate, endDate, 20));
        overview.setTutorialContentSummary(queryTutorialContentSummary());
        overview.setTutorialBooks(queryTutorialBookMetrics());
        overview.setTutorialPosts(queryTutorialPostMetrics());
        overview.setConversionFunnel(queryConversionFunnel(startDate, endDate, overview));
        return overview;
    }

    @Override
    public SiteAnalyticsOverviewVO.MetricSummary getTodayMetrics() {
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        return queryRangeSummary(today, today);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void aggregateRecentDays() {
        LocalDate today = LocalDate.now(BUSINESS_ZONE);
        for (int daysAgo = 0; daysAgo < 3; daysAgo++) {
            aggregateDate(today.minusDays(daysAgo));
        }
    }

    @Override
    public void cleanupExpiredEvents() {
        LocalDate cutoffDate = LocalDate.now(BUSINESS_ZONE).minusDays(EVENT_RETENTION_DAYS);
        jdbcTemplate.update("DELETE FROM site_visit_event WHERE eventTime < ?", startOfDay(cutoffDate));
    }

    private void aggregateDate(LocalDate date) {
        Timestamp start = startOfDay(date);
        Timestamp end = startOfDay(date.plusDays(1));
        java.sql.Date sqlDate = java.sql.Date.valueOf(date);
        jdbcTemplate.update("DELETE FROM site_analytics_daily WHERE statDate = ?", sqlDate);
        int inserted = jdbcTemplate.update("INSERT INTO site_analytics_daily "
                        + "(statDate, pv, uv, dau, loggedInVisitors, createTime, updateTime) "
                        + "SELECT ?, COUNT(1), COUNT(DISTINCT visitorHash), "
                        + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN userId END), "
                        + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN visitorHash END), NOW(), NOW() "
                        + "FROM site_visit_event WHERE eventTime >= ? AND eventTime < ? HAVING COUNT(1) > 0",
                sqlDate, start, end);
        if (inserted == 0) {
            jdbcTemplate.update("INSERT INTO site_analytics_daily "
                            + "(statDate, pv, uv, dau, loggedInVisitors, createTime, updateTime) "
                            + "VALUES (?, 0, 0, 0, 0, NOW(), NOW())",
                    sqlDate);
        }

        jdbcTemplate.update("DELETE FROM site_analytics_dimension_daily WHERE statDate = ?", sqlDate);
        aggregateDimension(sqlDate, start, end, "page", PAGE_DIMENSION_EXPRESSION, null);
        aggregateDimension(sqlDate, start, end, "source", "sourceName", null);
        aggregateDimension(sqlDate, start, end, "device", "deviceType", null);
        aggregateDimension(sqlDate, start, end, "country", "countryName", null);
        aggregateDimension(sqlDate, start, end, "china_province", "provinceName",
                "countryName = '中国' AND provinceName <> ''");
        aggregateDimension(sqlDate, start, end, "city", "CONCAT(countryName, ' · ', cityName)",
                "cityName <> ''");
    }

    private void aggregateDimension(java.sql.Date date, Timestamp start, Timestamp end,
            String dimensionType, String columnName, String extraWhereClause) {
        StringBuilder sql = new StringBuilder();
        sql.append("INSERT INTO site_analytics_dimension_daily ")
                .append("(statDate, dimensionType, dimensionValue, pv, uv, dau, createTime, updateTime) ")
                .append("SELECT ?, ?, ").append(columnName)
                .append(", COUNT(1), COUNT(DISTINCT visitorHash), ")
                .append("COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN userId END), NOW(), NOW() ")
                .append("FROM site_visit_event WHERE eventTime >= ? AND eventTime < ? ");
        if (StringUtils.isNotBlank(extraWhereClause)) {
            sql.append("AND ").append(extraWhereClause).append(' ');
        }
        sql.append("GROUP BY ").append(columnName);
        jdbcTemplate.update(sql.toString(), date, dimensionType, start, end);
    }

    private Map<LocalDate, SiteAnalyticsOverviewVO.DailyMetric> queryDailyMetrics(LocalDate startDate,
            LocalDate endDate) {
        Map<LocalDate, SiteAnalyticsOverviewVO.DailyMetric> result = new LinkedHashMap<>();
        for (LocalDate date = startDate; !date.isAfter(endDate); date = date.plusDays(1)) {
            SiteAnalyticsOverviewVO.DailyMetric metric = new SiteAnalyticsOverviewVO.DailyMetric();
            metric.setDate(date);
            result.put(date, metric);
        }

        LocalDate liveCutoff = LocalDate.now(BUSINESS_ZONE).minusDays(2);
        LocalDate historicalEnd = min(endDate, liveCutoff.minusDays(1));
        if (!startDate.isAfter(historicalEnd)) {
            jdbcTemplate.query("SELECT statDate, pv, uv, dau, loggedInVisitors FROM site_analytics_daily "
                            + "WHERE statDate >= ? AND statDate <= ? ORDER BY statDate",
                    (RowCallbackHandler) row -> mergeDailyMetric(result, row.getDate("statDate").toLocalDate(), row.getLong("pv"),
                            row.getLong("uv"), row.getLong("dau"), row.getLong("loggedInVisitors")),
                    java.sql.Date.valueOf(startDate), java.sql.Date.valueOf(historicalEnd));
        }

        LocalDate rawStart = max(startDate, liveCutoff);
        if (!rawStart.isAfter(endDate)) {
            jdbcTemplate.query("SELECT DATE(eventTime) AS statDate, COUNT(1) AS pv, "
                            + "COUNT(DISTINCT visitorHash) AS uv, "
                            + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN userId END) AS dau, "
                            + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN visitorHash END) AS loggedInVisitors "
                            + "FROM site_visit_event WHERE eventTime >= ? AND eventTime < ? GROUP BY DATE(eventTime) "
                            + "ORDER BY statDate",
                    (RowCallbackHandler) row -> mergeDailyMetric(result, row.getDate("statDate").toLocalDate(), row.getLong("pv"),
                            row.getLong("uv"), row.getLong("dau"), row.getLong("loggedInVisitors")),
                    startOfDay(rawStart), startOfDay(endDate.plusDays(1)));
        }
        return result;
    }

    private void mergeDailyMetric(Map<LocalDate, SiteAnalyticsOverviewVO.DailyMetric> result, LocalDate date,
            long pv, long uv, long dau, long loggedInVisitors) {
        SiteAnalyticsOverviewVO.DailyMetric metric = result.get(date);
        if (metric == null) {
            return;
        }
        metric.setPv(pv);
        metric.setUv(uv);
        metric.setDau(dau);
        metric.setLoggedInVisitors(loggedInVisitors);
    }

    private List<SiteAnalyticsOverviewVO.DimensionMetric> queryDimensions(String dimensionType,
            LocalDate startDate, LocalDate endDate, int limit) {
        Map<String, long[]> values = new HashMap<>();
        LocalDate liveCutoff = LocalDate.now(BUSINESS_ZONE).minusDays(EVENT_RETENTION_DAYS);
        LocalDate historicalEnd = min(endDate, liveCutoff.minusDays(1));
        if (!startDate.isAfter(historicalEnd)) {
            String dimensionExpr = "page".equals(dimensionType)
                    ? PAGE_DIMENSION_EXPRESSION.replace("pagePath", "dimensionValue")
                    : "dimensionValue";
            jdbcTemplate.query("SELECT " + dimensionExpr + " AS dimVal, SUM(pv) AS pv, SUM(uv) AS uv, SUM(dau) AS dau "
                            + "FROM site_analytics_dimension_daily WHERE dimensionType = ? "
                            + "AND statDate >= ? AND statDate <= ? GROUP BY " + dimensionExpr,
                    (RowCallbackHandler) row -> mergeDimension(values, row.getString("dimVal"), row.getLong("pv"),
                            row.getLong("uv"), row.getLong("dau")),
                    dimensionType, java.sql.Date.valueOf(startDate), java.sql.Date.valueOf(historicalEnd));
        }

        LocalDate rawStart = max(startDate, liveCutoff);
        if (!rawStart.isAfter(endDate)) {
            String column = resolveDimensionColumn(dimensionType);
            String extraWhere = resolveDimensionExtraWhere(dimensionType);
            StringBuilder rawSql = new StringBuilder();
            rawSql.append("SELECT ").append(column).append(" AS dimensionValue, COUNT(1) AS pv, ")
                    .append("COUNT(DISTINCT visitorHash) AS uv, ")
                    .append("COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN userId END) AS dau ")
                    .append("FROM site_visit_event WHERE eventTime >= ? AND eventTime < ? ");
            if (StringUtils.isNotBlank(extraWhere)) {
                rawSql.append("AND ").append(extraWhere).append(' ');
            }
            rawSql.append("GROUP BY ").append(column);
            jdbcTemplate.query(rawSql.toString(),
                    (RowCallbackHandler) row -> mergeDimension(values, row.getString("dimensionValue"), row.getLong("pv"),
                            row.getLong("uv"), row.getLong("dau")),
                    startOfDay(rawStart), startOfDay(endDate.plusDays(1)));
        }

        long totalPv = values.values().stream().mapToLong(item -> item[0]).sum();
        List<SiteAnalyticsOverviewVO.DimensionMetric> metrics = new ArrayList<>();
        values.forEach((name, counts) -> {
            SiteAnalyticsOverviewVO.DimensionMetric metric = new SiteAnalyticsOverviewVO.DimensionMetric();
            metric.setName(StringUtils.defaultIfBlank(name, "unknown"));
            metric.setPv(counts[0]);
            metric.setUv(counts[1]);
            metric.setDau(counts[2]);
            metric.setPercentage(totalPv == 0 ? 0D : round(counts[0] * 100D / totalPv));
            metrics.add(metric);
        });
        metrics.sort(Comparator.comparing(SiteAnalyticsOverviewVO.DimensionMetric::getPv).reversed());
        return metrics.size() > limit ? new ArrayList<>(metrics.subList(0, limit)) : metrics;
    }

    private void mergeDimension(Map<String, long[]> values, String name, long pv, long uv, long dau) {
        long[] target = values.computeIfAbsent(StringUtils.defaultIfBlank(name, "unknown"), key -> new long[3]);
        target[0] += pv;
        target[1] += uv;
        target[2] += dau;
    }

    private SiteAnalyticsOverviewVO.TutorialContentSummary queryTutorialContentSummary() {
        String sql = "SELECT "
                + "(SELECT COUNT(1) FROM blog_book WHERE isDelete = 0 AND status = 'enabled') AS bookCount, "
                + "(SELECT COUNT(1) FROM blog_post bp "
                + "LEFT JOIN blog_chapter bc ON bc.id = bp.chapterId AND bc.isDelete = 0 "
                + "LEFT JOIN blog_book bb ON bb.id = bc.bookId AND bb.isDelete = 0 "
                + "WHERE bp.isDelete = 0 AND bp.status = 'published' "
                + "AND (bp.chapterId IS NULL OR (bc.id IS NOT NULL AND bb.status = 'enabled'))) AS postCount, "
                + "(SELECT COUNT(1) FROM blog_post_read_event bpre "
                + "JOIN blog_post bp ON bp.id = bpre.postId AND bp.isDelete = 0 AND bp.status = 'published' "
                + "LEFT JOIN blog_chapter bc ON bc.id = bp.chapterId AND bc.isDelete = 0 "
                + "LEFT JOIN blog_book bb ON bb.id = bc.bookId AND bb.isDelete = 0 "
                + "WHERE bp.chapterId IS NULL OR (bc.id IS NOT NULL AND bb.status = 'enabled')) AS effectiveReadCount, "
                + "(SELECT COUNT(DISTINCT bpre.readerKey) FROM blog_post_read_event bpre "
                + "JOIN blog_post bp ON bp.id = bpre.postId AND bp.isDelete = 0 AND bp.status = 'published' "
                + "LEFT JOIN blog_chapter bc ON bc.id = bp.chapterId AND bc.isDelete = 0 "
                + "LEFT JOIN blog_book bb ON bb.id = bc.bookId AND bb.isDelete = 0 "
                + "WHERE bp.chapterId IS NULL OR (bc.id IS NOT NULL AND bb.status = 'enabled')) AS uniqueReaderCount, "
                + "(SELECT COUNT(1) FROM blog_book_favorite bbf JOIN blog_book bb ON bb.id = bbf.bookId "
                + "WHERE bbf.isDelete = 0 AND bb.isDelete = 0 AND bb.status = 'enabled') AS bookFavoriteCount, "
                + "(SELECT COUNT(1) FROM blog_post_favorite bpf "
                + "JOIN blog_post bp ON bp.id = bpf.postId AND bp.isDelete = 0 AND bp.status = 'published' "
                + "LEFT JOIN blog_chapter bc ON bc.id = bp.chapterId AND bc.isDelete = 0 "
                + "LEFT JOIN blog_book bb ON bb.id = bc.bookId AND bb.isDelete = 0 "
                + "WHERE bpf.isDelete = 0 AND (bp.chapterId IS NULL "
                + "OR (bc.id IS NOT NULL AND bb.status = 'enabled'))) AS postFavoriteCount";
        return jdbcTemplate.queryForObject(sql, (row, index) -> {
            SiteAnalyticsOverviewVO.TutorialContentSummary summary =
                    new SiteAnalyticsOverviewVO.TutorialContentSummary();
            summary.setBookCount(row.getLong("bookCount"));
            summary.setPostCount(row.getLong("postCount"));
            summary.setEffectiveReadCount(row.getLong("effectiveReadCount"));
            summary.setUniqueReaderCount(row.getLong("uniqueReaderCount"));
            summary.setBookFavoriteCount(row.getLong("bookFavoriteCount"));
            summary.setPostFavoriteCount(row.getLong("postFavoriteCount"));
            return summary;
        });
    }

    private List<SiteAnalyticsOverviewVO.TutorialBookMetric> queryTutorialBookMetrics() {
        String sql = "SELECT bb.id, bb.title, bb.slug, bb.memberOnly, "
                + "COUNT(DISTINCT CASE WHEN bp.id IS NOT NULL THEN bc.id END) AS chapterCount, "
                + "COUNT(DISTINCT bp.id) AS postCount, "
                + "(SELECT COUNT(1) FROM blog_post_read_event bpre "
                + "JOIN blog_post read_post ON read_post.id = bpre.postId "
                + "AND read_post.isDelete = 0 AND read_post.status = 'published' "
                + "JOIN blog_chapter read_chapter ON read_chapter.id = read_post.chapterId "
                + "AND read_chapter.isDelete = 0 "
                + "WHERE bpre.bookId = bb.id AND read_chapter.bookId = bb.id) AS effectiveReadCount, "
                + "(SELECT COUNT(DISTINCT bpre.readerKey) FROM blog_post_read_event bpre "
                + "JOIN blog_post read_post ON read_post.id = bpre.postId "
                + "AND read_post.isDelete = 0 AND read_post.status = 'published' "
                + "JOIN blog_chapter read_chapter ON read_chapter.id = read_post.chapterId "
                + "AND read_chapter.isDelete = 0 "
                + "WHERE bpre.bookId = bb.id AND read_chapter.bookId = bb.id) AS uniqueReaderCount, "
                + "(SELECT COUNT(1) FROM blog_book_favorite bbf "
                + "WHERE bbf.bookId = bb.id AND bbf.isDelete = 0) AS favoriteCount "
                + "FROM blog_book bb "
                + "LEFT JOIN blog_chapter bc ON bc.bookId = bb.id AND bc.isDelete = 0 "
                + "LEFT JOIN blog_post bp ON bp.chapterId = bc.id AND bp.isDelete = 0 AND bp.status = 'published' "
                + "WHERE bb.isDelete = 0 AND bb.status = 'enabled' "
                + "GROUP BY bb.id, bb.title, bb.slug, bb.memberOnly "
                + "ORDER BY effectiveReadCount DESC, favoriteCount DESC, bb.updateTime DESC, bb.id DESC";
        return jdbcTemplate.query(sql, (row, index) -> {
            SiteAnalyticsOverviewVO.TutorialBookMetric metric =
                    new SiteAnalyticsOverviewVO.TutorialBookMetric();
            metric.setId(row.getLong("id"));
            metric.setTitle(row.getString("title"));
            metric.setSlug(row.getString("slug"));
            metric.setMemberOnly(row.getInt("memberOnly"));
            metric.setChapterCount(row.getLong("chapterCount"));
            metric.setPostCount(row.getLong("postCount"));
            metric.setEffectiveReadCount(row.getLong("effectiveReadCount"));
            metric.setUniqueReaderCount(row.getLong("uniqueReaderCount"));
            metric.setFavoriteCount(row.getLong("favoriteCount"));
            return metric;
        });
    }

    private List<SiteAnalyticsOverviewVO.TutorialPostMetric> queryTutorialPostMetrics() {
        String sql = "SELECT bp.id, bp.title, bp.slug, bp.memberOnly, "
                + "bc.id AS chapterId, bc.title AS chapterTitle, bb.id AS bookId, bb.title AS bookTitle, "
                + "(SELECT COUNT(1) FROM blog_post_favorite bpf "
                + "WHERE bpf.postId = bp.id AND bpf.isDelete = 0) AS favoriteCount "
                + ", (SELECT COUNT(1) FROM blog_post_read_event bpre "
                + "WHERE bpre.postId = bp.id) AS effectiveReadCount "
                + ", (SELECT COUNT(DISTINCT bpre.readerKey) FROM blog_post_read_event bpre "
                + "WHERE bpre.postId = bp.id) AS uniqueReaderCount "
                + "FROM blog_post bp "
                + "LEFT JOIN blog_chapter bc ON bc.id = bp.chapterId AND bc.isDelete = 0 "
                + "LEFT JOIN blog_book bb ON bb.id = bc.bookId AND bb.isDelete = 0 "
                + "WHERE bp.isDelete = 0 AND bp.status = 'published' "
                + "AND (bp.chapterId IS NULL OR (bc.id IS NOT NULL AND bb.status = 'enabled')) "
                + "ORDER BY effectiveReadCount DESC, favoriteCount DESC, bp.updateTime DESC, bp.id DESC";
        return jdbcTemplate.query(sql, (row, index) -> {
            SiteAnalyticsOverviewVO.TutorialPostMetric metric =
                    new SiteAnalyticsOverviewVO.TutorialPostMetric();
            metric.setId(row.getLong("id"));
            metric.setTitle(row.getString("title"));
            metric.setSlug(row.getString("slug"));
            metric.setMemberOnly(row.getInt("memberOnly"));
            metric.setEffectiveReadCount(row.getLong("effectiveReadCount"));
            metric.setUniqueReaderCount(row.getLong("uniqueReaderCount"));
            metric.setFavoriteCount(row.getLong("favoriteCount"));
            metric.setChapterId(nullableLong(row, "chapterId"));
            metric.setChapterTitle(row.getString("chapterTitle"));
            metric.setBookId(nullableLong(row, "bookId"));
            metric.setBookTitle(row.getString("bookTitle"));
            return metric;
        });
    }

    private Long nullableLong(java.sql.ResultSet row, String columnName) throws java.sql.SQLException {
        long value = row.getLong(columnName);
        return row.wasNull() ? null : value;
    }

    private SiteAnalyticsOverviewVO.ConversionFunnel queryConversionFunnel(LocalDate startDate,
            LocalDate endDate, SiteAnalyticsOverviewVO overview) {
        SiteAnalyticsOverviewVO.ConversionFunnel funnel = new SiteAnalyticsOverviewVO.ConversionFunnel();
        long visitors = overview.getSummary() == null || overview.getSummary().getUv() == null
                ? 0L : overview.getSummary().getUv();
        funnel.setVisitors(visitors);
        Timestamp startTs = startOfDay(startDate);
        Timestamp endTs = startOfDay(endDate.plusDays(1));

        try {
            Long registrations = jdbcTemplate.queryForObject(
                    "SELECT COUNT(1) FROM user WHERE isDelete = 0 AND createTime >= ? AND createTime < ?",
                    Long.class, startTs, endTs);
            long regCount = registrations == null ? 0L : registrations;
            funnel.setRegistrations(regCount);
            funnel.setRegisterRate(visitors == 0 ? 0D : round(regCount * 100D / visitors));

            jdbcTemplate.query(
                    "SELECT COUNT(DISTINCT userId) AS payingUsers, COUNT(1) AS paidOrders, "
                            + "COALESCE(SUM(CASE WHEN UPPER(COALESCE(currency, 'CNY')) = 'USD' THEN 0 ELSE COALESCE(orderAmount, 0) END), 0) AS revCny, "
                            + "COALESCE(SUM(CASE WHEN UPPER(COALESCE(currency, 'CNY')) = 'USD' THEN COALESCE(orderAmount, 0) ELSE 0 END), 0) AS revUsd "
                            + "FROM member_order WHERE orderStatus = 'completed' "
                            + "AND COALESCE(payTime, createTime) >= ? AND COALESCE(payTime, createTime) < ?",
                    (RowCallbackHandler) row -> {
                        long payUsers = row.getLong("payingUsers");
                        funnel.setPayingUsers(payUsers);
                        funnel.setPaidOrders(row.getLong("paidOrders"));
                        funnel.setPaidRevenueCny(round2(row.getDouble("revCny")));
                        funnel.setPaidRevenueUsd(round2(row.getDouble("revUsd")));
                        funnel.setPaymentRateFromRegister(regCount == 0 ? 0D : round(payUsers * 100D / regCount));
                    },
                    startTs, endTs);

            funnel.setByCountry(queryFunnelBreakdown("countryName", overview.getCountryDistribution(), startTs, endTs, 20));
            funnel.setByLandingPath(queryFunnelBreakdown("landingPath", overview.getTopPages(), startTs, endTs, 20));
            funnel.setBySource(queryFunnelBreakdown("sourceName", overview.getTopSources(), startTs, endTs, 20));
        } catch (Exception ignored) {
            // Gracefully return visitor-only funnel if attribution/user/order tables are absent in minimal test DBs.
        }
        return funnel;
    }

    private List<SiteAnalyticsOverviewVO.FunnelBreakdownMetric> queryFunnelBreakdown(
            String attrColumn, List<SiteAnalyticsOverviewVO.DimensionMetric> trafficDims,
            Timestamp startTs, Timestamp endTs, int limit) {
        Map<String, SiteAnalyticsOverviewVO.FunnelBreakdownMetric> map = new LinkedHashMap<>();
        if (trafficDims != null) {
            for (SiteAnalyticsOverviewVO.DimensionMetric dim : trafficDims) {
                String key = normalizeFunnelKey(attrColumn, dim.getName());
                SiteAnalyticsOverviewVO.FunnelBreakdownMetric item = map.computeIfAbsent(key, k -> {
                    SiteAnalyticsOverviewVO.FunnelBreakdownMetric m = new SiteAnalyticsOverviewVO.FunnelBreakdownMetric();
                    m.setName(k);
                    return m;
                });
                item.setVisitors(item.getVisitors() + (dim.getUv() == null ? 0L : dim.getUv()));
            }
        }

        String colExpr = "COALESCE(NULLIF(ua." + attrColumn + ", ''), "
                + ("countryName".equals(attrColumn) ? "'未知'" : "landingPath".equals(attrColumn) ? "'/'" : "'direct'")
                + ")";

        jdbcTemplate.query(
                "SELECT " + colExpr + " AS dimVal, COUNT(DISTINCT ua.userId) AS regs "
                        + "FROM user_attribution ua "
                        + "JOIN user u ON u.id = ua.userId AND u.isDelete = 0 "
                        + "WHERE u.createTime >= ? AND u.createTime < ? "
                        + "GROUP BY " + colExpr,
                (RowCallbackHandler) row -> {
                    String key = normalizeFunnelKey(attrColumn, row.getString("dimVal"));
                    SiteAnalyticsOverviewVO.FunnelBreakdownMetric item = map.computeIfAbsent(key, k -> {
                        SiteAnalyticsOverviewVO.FunnelBreakdownMetric m = new SiteAnalyticsOverviewVO.FunnelBreakdownMetric();
                        m.setName(k);
                        return m;
                    });
                    item.setRegistrations(item.getRegistrations() + row.getLong("regs"));
                },
                startTs, endTs);

        jdbcTemplate.query(
                "SELECT " + colExpr + " AS dimVal, COUNT(DISTINCT mo.userId) AS payUsers, COUNT(1) AS orders, "
                        + "COALESCE(SUM(CASE WHEN UPPER(COALESCE(mo.currency, 'CNY')) = 'USD' THEN 0 ELSE COALESCE(mo.orderAmount, 0) END), 0) AS revCny, "
                        + "COALESCE(SUM(CASE WHEN UPPER(COALESCE(mo.currency, 'CNY')) = 'USD' THEN COALESCE(mo.orderAmount, 0) ELSE 0 END), 0) AS revUsd "
                        + "FROM member_order mo "
                        + "LEFT JOIN user_attribution ua ON ua.userId = mo.userId "
                        + "WHERE mo.orderStatus = 'completed' "
                        + "AND COALESCE(mo.payTime, mo.createTime) >= ? AND COALESCE(mo.payTime, mo.createTime) < ? "
                        + "GROUP BY " + colExpr,
                (RowCallbackHandler) row -> {
                    String key = normalizeFunnelKey(attrColumn, row.getString("dimVal"));
                    SiteAnalyticsOverviewVO.FunnelBreakdownMetric item = map.computeIfAbsent(key, k -> {
                        SiteAnalyticsOverviewVO.FunnelBreakdownMetric m = new SiteAnalyticsOverviewVO.FunnelBreakdownMetric();
                        m.setName(k);
                        return m;
                    });
                    item.setPayingUsers(item.getPayingUsers() + row.getLong("payUsers"));
                    item.setPaidOrders(item.getPaidOrders() + row.getLong("orders"));
                    item.setPaidRevenueCny(round2(item.getPaidRevenueCny() + row.getDouble("revCny")));
                    item.setPaidRevenueUsd(round2(item.getPaidRevenueUsd() + row.getDouble("revUsd")));
                },
                startTs, endTs);

        List<SiteAnalyticsOverviewVO.FunnelBreakdownMetric> list = new ArrayList<>(map.values());
        for (SiteAnalyticsOverviewVO.FunnelBreakdownMetric item : list) {
            long uv = item.getVisitors();
            long reg = item.getRegistrations();
            item.setRegisterRate(uv == 0 ? 0D : round(reg * 100D / uv));
            item.setPaymentRate(reg == 0 ? 0D : round(item.getPayingUsers() * 100D / reg));
        }
        list.sort(Comparator.comparing(SiteAnalyticsOverviewVO.FunnelBreakdownMetric::getPayingUsers).reversed()
                .thenComparing(Comparator.comparing(SiteAnalyticsOverviewVO.FunnelBreakdownMetric::getRegistrations).reversed())
                .thenComparing(Comparator.comparing(SiteAnalyticsOverviewVO.FunnelBreakdownMetric::getVisitors).reversed()));
        return list.size() > limit ? new ArrayList<>(list.subList(0, limit)) : list;
    }

    private String normalizeFunnelKey(String attrColumn, String raw) {
        if (StringUtils.isBlank(raw)) {
            return "countryName".equals(attrColumn) ? "未知" : "landingPath".equals(attrColumn) ? "/" : "direct";
        }
        String val = raw.trim();
        if ("landingPath".equals(attrColumn) && val.startsWith("/#")) {
            val = val.substring(2);
            if (StringUtils.isBlank(val)) {
                val = "/";
            }
        }
        return val;
    }

    private double round2(double value) {
        return Math.round(value * 100D) / 100D;
    }

    private String resolveDimensionColumn(String dimensionType) {
        if ("page".equals(dimensionType)) {
            return PAGE_DIMENSION_EXPRESSION;
        }
        if ("source".equals(dimensionType)) {
            return "sourceName";
        }
        if ("device".equals(dimensionType)) {
            return "deviceType";
        }
        if ("country".equals(dimensionType)) {
            return "countryName";
        }
        if ("china_province".equals(dimensionType)) {
            return "provinceName";
        }
        if ("city".equals(dimensionType)) {
            return "CONCAT(countryName, ' · ', cityName)";
        }
        throw new BusinessException(ErrorCode.PARAMS_ERROR, "Unsupported analytics dimension");
    }

    private String resolveDimensionExtraWhere(String dimensionType) {
        if ("china_province".equals(dimensionType)) {
            return "countryName = '中国' AND provinceName <> ''";
        }
        if ("city".equals(dimensionType)) {
            return "cityName <> ''";
        }
        return null;
    }

    private SiteAnalyticsOverviewVO.MetricSummary queryRangeSummary(LocalDate startDate, LocalDate endDate) {
        SiteAnalyticsOverviewVO.MetricSummary summary = new SiteAnalyticsOverviewVO.MetricSummary();
        if (startDate.isAfter(endDate)) {
            return summary;
        }
        LocalDate liveCutoff = LocalDate.now(BUSINESS_ZONE).minusDays(EVENT_RETENTION_DAYS);
        LocalDate historicalEnd = min(endDate, liveCutoff.minusDays(1));
        if (!startDate.isAfter(historicalEnd)) {
            jdbcTemplate.query("SELECT COALESCE(SUM(pv), 0) AS pv, COALESCE(SUM(uv), 0) AS uv, "
                            + "COALESCE(SUM(dau), 0) AS dau, COALESCE(SUM(loggedInVisitors), 0) AS loggedInVisitors "
                            + "FROM site_analytics_daily WHERE statDate >= ? AND statDate <= ?",
                    (RowCallbackHandler) row -> {
                        summary.setPv(summary.getPv() + row.getLong("pv"));
                        summary.setUv(summary.getUv() + row.getLong("uv"));
                        summary.setDau(summary.getDau() + row.getLong("dau"));
                        summary.setLoggedInVisitors(summary.getLoggedInVisitors() + row.getLong("loggedInVisitors"));
                    },
                    java.sql.Date.valueOf(startDate), java.sql.Date.valueOf(historicalEnd));
        }
        LocalDate rawStart = max(startDate, liveCutoff);
        if (!rawStart.isAfter(endDate)) {
            jdbcTemplate.query("SELECT COUNT(1) AS pv, COUNT(DISTINCT visitorHash) AS uv, "
                            + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN userId END) AS dau, "
                            + "COUNT(DISTINCT CASE WHEN userId IS NOT NULL THEN visitorHash END) AS loggedInVisitors "
                            + "FROM site_visit_event WHERE eventTime >= ? AND eventTime < ?",
                    (RowCallbackHandler) row -> {
                        summary.setPv(summary.getPv() + row.getLong("pv"));
                        summary.setUv(summary.getUv() + row.getLong("uv"));
                        summary.setDau(summary.getDau() + row.getLong("dau"));
                        summary.setLoggedInVisitors(summary.getLoggedInVisitors() + row.getLong("loggedInVisitors"));
                    },
                    startOfDay(rawStart), startOfDay(endDate.plusDays(1)));
        }
        return summary;
    }

    private void applyChangeRates(SiteAnalyticsOverviewVO.MetricSummary current,
            SiteAnalyticsOverviewVO.MetricSummary previous) {
        current.setPvChangeRate(changeRate(current.getPv(), previous.getPv()));
        current.setUvChangeRate(changeRate(current.getUv(), previous.getUv()));
        current.setDauChangeRate(changeRate(current.getDau(), previous.getDau()));
        current.setLoggedInVisitorsChangeRate(
                changeRate(current.getLoggedInVisitors(), previous.getLoggedInVisitors()));
    }

    private double changeRate(long current, long previous) {
        if (previous == 0) {
            return current == 0 ? 0D : 100D;
        }
        return round((current - previous) * 100D / previous);
    }

    private double round(double value) {
        return Math.round(value * 10D) / 10D;
    }

    private String normalizePagePath(String value) {
        String pagePath = StringUtils.trimToEmpty(value);
        int queryIndex = pagePath.indexOf('?');
        if (queryIndex >= 0) {
            pagePath = pagePath.substring(0, queryIndex);
        }
        if (StringUtils.isBlank(pagePath) || pagePath.length() > 255 || !pagePath.startsWith("/")) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "Invalid pagePath");
        }
        return pagePath;
    }

    private String normalizeReferrerDomain(String value) {
        String normalized = normalizeText(value, 255);
        if (StringUtils.isBlank(normalized)) {
            return null;
        }
        try {
            URI uri = normalized.contains("://") ? URI.create(normalized) : URI.create("https://" + normalized);
            String host = StringUtils.lowerCase(uri.getHost(), Locale.ROOT);
            if (StringUtils.isBlank(host) || host.equals("localhost") || host.endsWith("ownai.icu")) {
                return null;
            }
            return host.length() > 255 ? host.substring(0, 255) : host;
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private String normalizeText(String value, int maxLength) {
        String normalized = StringUtils.trimToNull(value);
        if (normalized == null) {
            return null;
        }
        return normalized.length() > maxLength ? normalized.substring(0, maxLength) : normalized;
    }

    private String resolveDeviceType(String userAgent) {
        String normalized = StringUtils.defaultString(userAgent).toLowerCase(Locale.ROOT);
        if (normalized.contains("ipad") || normalized.contains("tablet")) {
            return "tablet";
        }
        if (normalized.contains("mobile") || normalized.contains("iphone") || normalized.contains("android")) {
            return "mobile";
        }
        return StringUtils.isBlank(normalized) ? "other" : "desktop";
    }

    private String resolveBrowserName(String userAgent) {
        String normalized = StringUtils.defaultString(userAgent).toLowerCase(Locale.ROOT);
        if (normalized.contains("edg/")) {
            return "Edge";
        }
        if (normalized.contains("firefox/")) {
            return "Firefox";
        }
        if (normalized.contains("chrome/") || normalized.contains("crios/")) {
            return "Chrome";
        }
        if (normalized.contains("safari/")) {
            return "Safari";
        }
        return "Other";
    }

    private String hashVisitorId(String visitorId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hashSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(visitorId.getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder(digest.length * 2);
            for (byte item : digest) {
                builder.append(String.format("%02x", item & 0xff));
            }
            return builder.toString();
        } catch (GeneralSecurityException e) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Unable to protect visitor identifier");
        }
    }

    private Timestamp startOfDay(LocalDate date) {
        return Timestamp.from(date.atStartOfDay(BUSINESS_ZONE).toInstant());
    }

    private LocalDate min(LocalDate first, LocalDate second) {
        return first.isBefore(second) ? first : second;
    }

    private LocalDate max(LocalDate first, LocalDate second) {
        return first.isAfter(second) ? first : second;
    }
}

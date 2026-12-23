package com.yupi.springbootinit.service;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.constant.UserConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.service.support.IpGeoLocationService;
import com.yupi.springbootinit.utils.NetUtils;
import jakarta.servlet.http.HttpServletRequest;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Server-side member asset delivery audit log, sliding-window anti-scraping rate limiter,
 * and free DESIGN.md trial quota tracker.
 */
@Service
@Slf4j
public class MemberDeliveryAuditService {

    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    public static final String CHANNEL_PROMPT_COPY = "prompt_copy";
    public static final String CHANNEL_DECONSTRUCTION = "deconstruction";
    public static final String CHANNEL_SOURCE_DOWNLOAD = "source_download";
    public static final String CHANNEL_DESIGN_SPEC = "design_spec";
    public static final String CHANNEL_DESIGN_SPEC_TRIAL = "design_spec_trial";
    public static final String CHANNEL_STYLE_BOARD = "style_board";
    public static final String CHANNEL_MCP_VISUAL_REF = "mcp_visual_ref";
    public static final String CHANNEL_MCP_DESIGN_SYSTEM = "mcp_design_system";
    public static final String CHANNEL_MCP_CODE = "mcp_code";

    public static final int DEFAULT_FREE_DESIGN_SPEC_TRIALS = 2;

    private final JdbcTemplate jdbcTemplate;
    private final IpGeoLocationService ipGeoLocationService;

    @Value("${ownai.delivery.audit.enabled:true}")
    private boolean auditEnabled = true;

    @Value("${ownai.delivery.rate-limit.member-hourly-limit:80}")
    private int memberHourlyLimit = 80;

    @Value("${ownai.delivery.trial.design-spec-limit:2}")
    private int freeDesignSpecTrialLimit = DEFAULT_FREE_DESIGN_SPEC_TRIALS;

    public MemberDeliveryAuditService(JdbcTemplate jdbcTemplate) {
        this(jdbcTemplate, null);
    }

    @Autowired
    public MemberDeliveryAuditService(JdbcTemplate jdbcTemplate,
            @Autowired(required = false) IpGeoLocationService ipGeoLocationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.ipGeoLocationService = ipGeoLocationService;
    }

    public int getFreeDesignSpecTrialLimit() {
        return Math.max(0, freeDesignSpecTrialLimit);
    }

    /**
     * Checks sliding 1-hour rate limit for non-admin authenticated users and records the delivery event.
     * Throws {@link BusinessException} with {@link ErrorCode#TOO_MANY_REQUESTS} when exceeded.
     */
    public void checkAndRecord(User user, Long artworkId, String channel, HttpServletRequest request, String detailNote) {
        if (!auditEnabled || user == null || user.getId() == null) {
            return;
        }
        String clientIp = request != null ? StringUtils.defaultString(NetUtils.getIpAddress(request)) : "";
        String userAgent = request != null ? truncate(request.getHeader("User-Agent"), 255) : "";
        String countryName = resolveCountry(clientIp);
        boolean isAdmin = UserConstant.ADMIN_ROLE.equals(user.getUserRole());
        enforceLimitAndInsert(user.getId(), artworkId, channel, clientIp, countryName, userAgent, detailNote, isAdmin);
    }

    public void checkAndRecord(User user, Long artworkId, String channel, HttpServletRequest request) {
        checkAndRecord(user, artworkId, channel, request, "");
    }

    /**
     * Checks sliding 1-hour rate limit and records MCP authenticated asset delivery.
     */
    public void checkAndRecordMcp(User user, Long artworkId, String channel, String detailNote) {
        if (!auditEnabled || user == null || user.getId() == null) {
            return;
        }
        boolean isAdmin = UserConstant.ADMIN_ROLE.equals(user.getUserRole());
        enforceLimitAndInsert(user.getId(), artworkId, channel, "mcp", "MCP", "OwnAI-MCP", detailNote, isAdmin);
    }

    /**
     * Counts distinct artworks already unlocked via free DESIGN.md trial by this user.
     */
    public int countTrialUsage(Long userId) {
        if (userId == null || userId <= 0) {
            return 0;
        }
        try {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(DISTINCT COALESCE(artworkId, id)) FROM member_delivery_log "
                            + "WHERE userId = ? AND channel = ? AND blocked = 0",
                    Integer.class, userId, CHANNEL_DESIGN_SPEC_TRIAL);
            return count == null ? 0 : count;
        } catch (Exception e) {
            log.warn("Failed to count design spec trials for userId={}: {}", userId, e.getMessage());
            return 0;
        }
    }

    /**
     * Checks whether this user already spent a free trial on the specified artwork (re-copying stays free).
     */
    public boolean hasTrialForArtwork(Long userId, Long artworkId) {
        if (userId == null || artworkId == null) {
            return false;
        }
        try {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(1) FROM member_delivery_log "
                            + "WHERE userId = ? AND artworkId = ? AND channel = ? AND blocked = 0",
                    Integer.class, userId, artworkId, CHANNEL_DESIGN_SPEC_TRIAL);
            return count != null && count > 0;
        } catch (Exception e) {
            return false;
        }
    }

    public int getRemainingTrials(Long userId) {
        return Math.max(0, getFreeDesignSpecTrialLimit() - countTrialUsage(userId));
    }

    /**
     * Admin query for delivery audit records, summary metrics, and top delivered artworks.
     */
    public Map<String, Object> queryDeliveryAudit(LocalDate startDate, LocalDate endDate,
            Long userId, Long artworkId, String channel, Integer blocked, int page, int pageSize) {
        LocalDate[] range = ResourceAnalyticsService.range(startDate, endDate);
        LocalDate from = range[0];
        LocalDate to = range[1];
        int safePage = Math.max(1, page);
        int safeSize = Math.max(1, Math.min(pageSize, 100));
        Timestamp startTs = Timestamp.valueOf(from.atStartOfDay());
        Timestamp endTs = Timestamp.valueOf(to.plusDays(1).atStartOfDay());

        StringBuilder where = new StringBuilder(" WHERE l.createTime >= ? AND l.createTime < ? ");
        List<Object> args = new ArrayList<>();
        args.add(startTs);
        args.add(endTs);
        if (userId != null && userId > 0) {
            where.append(" AND l.userId = ? ");
            args.add(userId);
        }
        if (artworkId != null && artworkId > 0) {
            where.append(" AND l.artworkId = ? ");
            args.add(artworkId);
        }
        if (StringUtils.isNotBlank(channel)) {
            where.append(" AND l.channel = ? ");
            args.add(channel.trim());
        }
        if (blocked != null && (blocked == 0 || blocked == 1)) {
            where.append(" AND l.blocked = ? ");
            args.add(blocked);
        }

        Long total = jdbcTemplate.queryForObject(
                "SELECT COUNT(1) FROM member_delivery_log l" + where,
                Long.class, args.toArray());

        List<Object> listArgs = new ArrayList<>(args);
        listArgs.add(safeSize);
        listArgs.add((safePage - 1) * safeSize);

        List<Map<String, Object>> records = jdbcTemplate.queryForList(
                "SELECT CAST(l.id AS CHAR) AS id, CAST(l.userId AS CHAR) AS userId, "
                        + "COALESCE(u.userName, u.userAccount, '') AS userName, "
                        + "COALESCE(u.userEmail, '') AS userEmail, "
                        + "CAST(l.artworkId AS CHAR) AS artworkId, "
                        + "COALESCE(a.title, '') AS artworkTitle, "
                        + "l.channel, l.clientIp, l.countryName, l.userAgent, l.blocked, l.detailNote, l.createTime "
                        + "FROM member_delivery_log l "
                        + "LEFT JOIN user u ON u.id = l.userId "
                        + "LEFT JOIN artwork a ON a.id = l.artworkId "
                        + where
                        + "ORDER BY l.createTime DESC, l.id DESC LIMIT ? OFFSET ?",
                listArgs.toArray());

        Map<String, Object> summary = jdbcTemplate.queryForMap(
                "SELECT COUNT(1) AS totalEvents, "
                        + "SUM(CASE WHEN l.blocked = 0 THEN 1 ELSE 0 END) AS deliveredCount, "
                        + "SUM(CASE WHEN l.blocked = 1 THEN 1 ELSE 0 END) AS blockedCount, "
                        + "COUNT(DISTINCT l.userId) AS uniqueUsers, "
                        + "COUNT(DISTINCT l.artworkId) AS uniqueArtworks "
                        + "FROM member_delivery_log l" + where,
                args.toArray());

        List<Map<String, Object>> topArtworks = jdbcTemplate.queryForList(
                "SELECT CAST(l.artworkId AS CHAR) AS artworkId, COALESCE(a.title, '未关联作品') AS artworkTitle, "
                        + "COUNT(1) AS deliveries, COUNT(DISTINCT l.userId) AS uniqueUsers "
                        + "FROM member_delivery_log l LEFT JOIN artwork a ON a.id = l.artworkId "
                        + where + " AND l.artworkId IS NOT NULL AND l.blocked = 0 "
                        + "GROUP BY l.artworkId, a.title ORDER BY deliveries DESC LIMIT 10",
                args.toArray());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("records", records);
        result.put("total", total == null ? 0L : total);
        result.put("summary", summary);
        result.put("topArtworks", topArtworks);
        result.put("hourlyLimit", memberHourlyLimit);
        return result;
    }

    private void enforceLimitAndInsert(Long userId, Long artworkId, String channel, String clientIp,
            String countryName, String userAgent, String detailNote, boolean isAdmin) {
        Timestamp now = Timestamp.valueOf(LocalDateTime.now(ZONE));
        Timestamp oneHourAgo = Timestamp.valueOf(LocalDateTime.now(ZONE).minusHours(1));
        boolean shouldBlock = false;

        if (!isAdmin && memberHourlyLimit > 0) {
            try {
                Integer hourlyCount = jdbcTemplate.queryForObject(
                        "SELECT COUNT(1) FROM member_delivery_log "
                                + "WHERE userId = ? AND blocked = 0 AND createTime >= ?",
                        Integer.class, userId, oneHourAgo);
                if (hourlyCount != null && hourlyCount >= memberHourlyLimit) {
                    shouldBlock = true;
                }
            } catch (Exception e) {
                log.warn("Skipped hourly rate limit check for userId={}: {}", userId, e.getMessage());
            }
        }

        try {
            jdbcTemplate.update(
                    "INSERT INTO member_delivery_log "
                            + "(id, userId, artworkId, channel, clientIp, countryName, userAgent, blocked, detailNote, createTime) "
                            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    IdWorker.getId(), userId, artworkId, truncate(channel, 32),
                    truncate(clientIp, 64), truncate(StringUtils.defaultIfBlank(countryName, "未知"), 64),
                    truncate(userAgent, 255), shouldBlock ? 1 : 0, truncate(detailNote, 255), now);
        } catch (Exception e) {
            log.warn("Failed to insert member_delivery_log for userId={}, channel={}: {}", userId, channel, e.getMessage());
        }

        if (shouldBlock) {
            throw new BusinessException(ErrorCode.TOO_MANY_REQUESTS,
                    "当前账号资源提取频次过高，为保护平台资源已临时限流，请 1 小时后再试");
        }
    }

    private String resolveCountry(String clientIp) {
        if (ipGeoLocationService == null || StringUtils.isBlank(clientIp)) {
            return "未知";
        }
        try {
            return ipGeoLocationService.resolve(clientIp).getCountry();
        } catch (Exception e) {
            return "未知";
        }
    }

    private String truncate(String val, int maxLen) {
        if (StringUtils.isBlank(val)) {
            return "";
        }
        String trimmed = val.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }
}

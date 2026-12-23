package com.yupi.springbootinit.service;

import com.yupi.springbootinit.service.support.IpGeoLocationService;
import com.yupi.springbootinit.utils.NetUtils;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Records first-touch acquisition attribution (landing path, UTM/referrer, geo) for newly registered users.
 * Never interrupts login/register flows on failure.
 */
@Service
@Slf4j
public class UserAttributionService {

    public static final String HEADER_VISITOR_ID = "X-Ownai-Visitor-Id";
    public static final String HEADER_LANDING_PATH = "X-Ownai-Landing-Path";
    public static final String HEADER_REFERRER = "X-Ownai-Referrer";
    public static final String HEADER_UTM_SOURCE = "X-Ownai-Utm-Source";
    public static final String HEADER_UTM_MEDIUM = "X-Ownai-Utm-Medium";
    public static final String HEADER_UTM_CAMPAIGN = "X-Ownai-Utm-Campaign";

    private final JdbcTemplate jdbcTemplate;
    private final IpGeoLocationService ipGeoLocationService;

    @Value("${site.analytics.hash-secret:ownai-site-analytics-local}")
    private String hashSecret;

    public UserAttributionService(JdbcTemplate jdbcTemplate) {
        this(jdbcTemplate, null);
    }

    @Autowired
    public UserAttributionService(JdbcTemplate jdbcTemplate,
            @Autowired(required = false) IpGeoLocationService ipGeoLocationService) {
        this.jdbcTemplate = jdbcTemplate;
        this.ipGeoLocationService = ipGeoLocationService;
    }

    /**
     * Records first-touch attribution for the user if no attribution row exists yet.
     * Safe to invoke on both register and auto-register/OAuth login endpoints.
     */
    public void recordFirstTouch(Long userId, String registerChannel, HttpServletRequest request) {
        if (userId == null || userId <= 0) {
            return;
        }
        try {
            Integer existing = jdbcTemplate.queryForObject(
                    "SELECT COUNT(1) FROM user_attribution WHERE userId = ?",
                    Integer.class, userId);
            if (existing != null && existing > 0) {
                return;
            }

            String rawVisitorId = readHeader(request, HEADER_VISITOR_ID, 128);
            String visitorHash = StringUtils.isNotBlank(rawVisitorId) ? hashVisitorId(rawVisitorId) : "";
            String landingPath = normalizeLandingPath(readHeader(request, HEADER_LANDING_PATH, 255));
            String referrerDomain = normalizeReferrerDomain(readHeader(request, HEADER_REFERRER, 120));
            String utmSource = normalizeText(readHeader(request, HEADER_UTM_SOURCE, 100), 100);
            String utmMedium = normalizeText(readHeader(request, HEADER_UTM_MEDIUM, 100), 100);
            String utmCampaign = normalizeText(readHeader(request, HEADER_UTM_CAMPAIGN, 150), 150);

            String clientIp = request != null ? NetUtils.getIpAddress(request) : null;
            IpGeoLocationService.GeoLocation geo = ipGeoLocationService != null
                    ? ipGeoLocationService.resolve(clientIp)
                    : IpGeoLocationService.GeoLocation.UNKNOWN;
            String countryName = geo.getCountry();
            String provinceName = geo.getProvince();
            String cityName = geo.getCity();

            // Fallback: recover first-touch landing page & source from site_visit_event by visitorHash
            if (StringUtils.isNotBlank(visitorHash)
                    && (StringUtils.isBlank(landingPath) || "/".equals(landingPath))
                    && StringUtils.isBlank(utmSource)
                    && StringUtils.isBlank(referrerDomain)) {
                try {
                    List<Map<String, Object>> visits = jdbcTemplate.queryForList(
                            "SELECT pagePath, sourceName, referrerDomain, utmSource, utmMedium, utmCampaign, "
                                    + "countryName, provinceName, cityName "
                                    + "FROM site_visit_event WHERE visitorHash = ? ORDER BY eventTime ASC LIMIT 1",
                            visitorHash);
                    if (!visits.isEmpty()) {
                        Map<String, Object> first = visits.get(0);
                        landingPath = normalizeLandingPath(asString(first.get("pagePath")));
                        referrerDomain = StringUtils.defaultIfBlank(referrerDomain,
                                normalizeReferrerDomain(asString(first.get("referrerDomain"))));
                        utmSource = StringUtils.defaultIfBlank(utmSource, normalizeText(asString(first.get("utmSource")), 100));
                        utmMedium = StringUtils.defaultIfBlank(utmMedium, normalizeText(asString(first.get("utmMedium")), 100));
                        utmCampaign = StringUtils.defaultIfBlank(utmCampaign, normalizeText(asString(first.get("utmCampaign")), 150));
                        if ("未知".equals(countryName) && StringUtils.isNotBlank(asString(first.get("countryName")))) {
                            countryName = normalizeText(asString(first.get("countryName")), 64);
                            provinceName = normalizeText(asString(first.get("provinceName")), 64);
                            cityName = normalizeText(asString(first.get("cityName")), 64);
                        }
                    }
                } catch (Exception ignored) {
                    // site_visit_event may not exist in isolated unit tests
                }
            }

            if (StringUtils.isBlank(landingPath)) {
                landingPath = "/";
            }
            String sourceName = StringUtils.defaultIfBlank(utmSource,
                    StringUtils.defaultIfBlank(referrerDomain, "direct"));
            String safeChannel = normalizeText(registerChannel, 32);
            Timestamp now = new Timestamp(System.currentTimeMillis());

            jdbcTemplate.update(
                    "INSERT IGNORE INTO user_attribution "
                            + "(userId, visitorHash, landingPath, sourceName, referrerDomain, utmSource, utmMedium, "
                            + "utmCampaign, countryName, provinceName, cityName, registerChannel, createTime) "
                            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    userId, visitorHash, landingPath, sourceName, referrerDomain,
                    utmSource, utmMedium, utmCampaign,
                    StringUtils.defaultIfBlank(countryName, "未知"),
                    StringUtils.defaultString(provinceName),
                    StringUtils.defaultString(cityName),
                    safeChannel, now);
        } catch (Exception e) {
            log.warn("Failed to record first-touch attribution for userId={}: {}", userId, e.getMessage());
        }
    }

    private String readHeader(HttpServletRequest request, String name, int maxLen) {
        if (request == null) {
            return "";
        }
        String raw = request.getHeader(name);
        if (StringUtils.isBlank(raw)) {
            return "";
        }
        try {
            raw = URLDecoder.decode(raw, StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            // keep raw value
        }
        return normalizeText(raw, maxLen);
    }

    static String normalizeLandingPath(String path) {
        if (StringUtils.isBlank(path)) {
            return "/";
        }
        String value = path.trim();
        int queryIdx = value.indexOf('?');
        if (queryIdx >= 0) {
            value = value.substring(0, queryIdx);
        }
        if (value.startsWith("/#")) {
            value = value.substring(2);
        }
        if (!value.startsWith("/")) {
            value = "/" + value;
        }
        if (value.length() > 1 && value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        if (value.matches("^/prompts/\\d+$")) {
            return "/prompts/:id";
        }
        if (value.matches("^/artwork/deconstruction/\\d+$")) {
            return "/artwork/deconstruction/:id";
        }
        return value.length() > 255 ? value.substring(0, 255) : value;
    }

    private String normalizeReferrerDomain(String referrer) {
        if (StringUtils.isBlank(referrer)) {
            return "";
        }
        String trimmed = referrer.trim();
        try {
            URI uri = trimmed.contains("://") ? URI.create(trimmed) : URI.create("https://" + trimmed);
            String host = uri.getHost();
            if (StringUtils.isNotBlank(host)) {
                return normalizeText(host.toLowerCase(Locale.ROOT), 120);
            }
        } catch (Exception ignored) {
            // fallback
        }
        return normalizeText(trimmed.toLowerCase(Locale.ROOT), 120);
    }

    private String normalizeText(String value, int maxLen) {
        if (StringUtils.isBlank(value)) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() > maxLen ? trimmed.substring(0, maxLen) : trimmed;
    }

    private String asString(Object obj) {
        return obj == null ? "" : String.valueOf(obj);
    }

    private String hashVisitorId(String visitorId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            String secret = StringUtils.defaultIfBlank(hashSecret, "ownai-site-analytics-local");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] bytes = mac.doFinal(visitorId.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Unable to hash visitorId", e);
        }
    }
}

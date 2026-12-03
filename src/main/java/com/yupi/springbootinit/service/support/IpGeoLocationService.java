package com.yupi.springbootinit.service.support;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.lionsoul.ip2region.service.Config;
import org.lionsoul.ip2region.service.Ip2Region;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Offline IPv4 geolocation resolver backed by ip2region xdb.
 */
@Service
@Slf4j
public class IpGeoLocationService {

    private static final String CLASSPATH_XDB = "/geo/ip2region_v4.xdb";
    private static final int MAX_FIELD_LEN = 64;

    private static final Map<String, String> CHINA_PROVINCE_ALIASES;
    private static final Set<String> LEGACY_CHINA_REGIONS = Collections.unmodifiableSet(
            new HashSet<>(Arrays.asList("华北", "华东", "华南", "华中", "东北", "西北", "西南")));

    static {
        Map<String, String> aliases = new LinkedHashMap<>();
        aliases.put("北京", "北京市");
        aliases.put("天津", "天津市");
        aliases.put("上海", "上海市");
        aliases.put("重庆", "重庆市");
        aliases.put("香港", "香港特别行政区");
        aliases.put("澳门", "澳门特别行政区");
        aliases.put("内蒙古", "内蒙古自治区");
        aliases.put("广西", "广西壮族自治区");
        aliases.put("西藏", "西藏自治区");
        aliases.put("宁夏", "宁夏回族自治区");
        aliases.put("新疆", "新疆维吾尔自治区");
        aliases.put("台湾", "台湾省");
        CHINA_PROVINCE_ALIASES = Collections.unmodifiableMap(aliases);
    }

    @Value("${site.analytics.ip2region-v4-path:}")
    private String externalXdbPath;

    private volatile Ip2Region ip2Region;

    @PostConstruct
    public void init() {
        try {
            Path xdbFile = resolveXdbFile();
            if (xdbFile != null) {
                Config v4Config = Config.custom()
                        .setCachePolicy(Config.VIndexCache)
                        .setSearchers(4)
                        .setXdbPath(xdbFile.toAbsolutePath().toString())
                        .asV4();
                this.ip2Region = Ip2Region.create(v4Config, null);
                log.info("Loaded ip2region IPv4 database with VIndexCache from {}", xdbFile.toAbsolutePath());
                return;
            }
        } catch (Exception e) {
            log.warn("VIndexCache init failed ({}), falling back to classpath BufferCache", e.getMessage());
        }

        try (InputStream is = openXdbStream()) {
            if (is == null) {
                log.warn("Missing {} on classpath; IP geolocation disabled", CLASSPATH_XDB);
                return;
            }
            Config v4Config = Config.custom()
                    .setCachePolicy(Config.BufferCache)
                    .setXdbInputStream(is)
                    .asV4();
            this.ip2Region = Ip2Region.create(v4Config, null);
            log.info("Loaded ip2region IPv4 database cleanly");
        } catch (Exception e) {
            log.warn("Failed to initialize ip2region database: {}", e.getMessage());
            this.ip2Region = null;
        }
    }

    @PreDestroy
    public void destroy() {
        Ip2Region current = this.ip2Region;
        this.ip2Region = null;
        if (current != null) {
            try {
                current.close();
            } catch (Exception e) {
                log.warn("Failed to close ip2region: {}", e.getMessage());
            }
        }
    }

    public GeoLocation resolve(String rawIp) {
        String ip = StringUtils.trimToNull(rawIp);
        if (ip == null || "unknown".equalsIgnoreCase(ip)) {
            return GeoLocation.UNKNOWN;
        }
        try {
            InetAddress addr = InetAddress.getByName(ip);
            if (addr.isAnyLocalAddress()
                    || addr.isLoopbackAddress()
                    || addr.isSiteLocalAddress()
                    || addr.isLinkLocalAddress()) {
                return GeoLocation.INTRANET;
            }
        } catch (Exception e) {
            return GeoLocation.UNKNOWN;
        }

        Ip2Region searcher = this.ip2Region;
        if (ip.contains(":") || searcher == null) {
            return GeoLocation.UNKNOWN;
        }
        try {
            return parseRegion(searcher.search(ip));
        } catch (Exception e) {
            log.debug("Failed to resolve geo for IP {}: {}", ip, e.getMessage());
            return GeoLocation.UNKNOWN;
        }
    }

    static GeoLocation parseRegion(String raw) {
        if (StringUtils.isBlank(raw)) {
            return GeoLocation.UNKNOWN;
        }
        String[] parts = raw.split("\\|", -1);
        String countryRaw;
        String provinceRaw;
        String cityRaw;
        String isoCode = "";
        if (parts.length >= 5) {
            String fifth = cleanToken(parts[4]);
            boolean isNewV3Format = fifth.matches("^[A-Za-z]{2}$")
                    || (fifth.isEmpty() && !LEGACY_CHINA_REGIONS.contains(cleanToken(parts[1])));
            if (isNewV3Format) {
                // v3 xdb format: Country|Province|City|ISP|ISO2
                countryRaw = parts[0];
                provinceRaw = parts[1];
                cityRaw = parts[2];
                if (fifth.matches("^[A-Za-z]{2}$")) {
                    isoCode = fifth.toUpperCase(Locale.ROOT);
                }
            } else {
                // Legacy xdb format: Country|Region|Province|City|ISP
                countryRaw = parts[0];
                provinceRaw = parts[2];
                cityRaw = parts[3];
            }
        } else if (parts.length == 4) {
            countryRaw = parts[0];
            provinceRaw = parts[1];
            cityRaw = parts[2];
        } else {
            return GeoLocation.UNKNOWN;
        }

        for (String part : parts) {
            String trimmed = part == null ? "" : part.trim();
            if ("内网IP".equals(trimmed) || "内网".equals(trimmed)) {
                return GeoLocation.INTRANET;
            }
        }

        String country = cleanToken(countryRaw);
        String province = cleanToken(provinceRaw);
        String city = cleanToken(cityRaw);
        if (country.isEmpty()) {
            return GeoLocation.UNKNOWN;
        }
        if ("中国".equals(country) || "China".equalsIgnoreCase(country)) {
            country = "中国";
            province = normalizeChinaProvince(province);
        } else if (!isoCode.isEmpty()) {
            country = localizeCountryFromIso(isoCode, country);
        }
        return new GeoLocation(clamp(country), clamp(province), clamp(city));
    }

    private static String localizeCountryFromIso(String isoCode, String fallback) {
        try {
            String localized = new Locale.Builder().setRegion(isoCode).build().getDisplayCountry(Locale.SIMPLIFIED_CHINESE);
            if (StringUtils.isNotBlank(localized) && !localized.equalsIgnoreCase(isoCode)) {
                return localized;
            }
        } catch (Exception ignored) {
            // Fall back to raw xdb country name when ISO code is non-standard.
        }
        return fallback;
    }

    static String normalizeChinaProvince(String province) {
        if (StringUtils.isBlank(province)) {
            return "";
        }
        String trimmed = province.trim();
        String alias = CHINA_PROVINCE_ALIASES.get(trimmed);
        if (alias != null) {
            return alias;
        }
        if (CHINA_PROVINCE_ALIASES.containsValue(trimmed)) {
            return trimmed;
        }
        if (trimmed.endsWith("省")
                || trimmed.endsWith("市")
                || trimmed.endsWith("自治区")
                || trimmed.endsWith("特别行政区")) {
            return trimmed;
        }
        return trimmed + "省";
    }

    private Path resolveXdbFile() throws Exception {
        if (StringUtils.isNotBlank(externalXdbPath)) {
            Path path = Paths.get(externalXdbPath.trim());
            if (Files.isRegularFile(path)) {
                return path;
            }
        }
        URL resourceUrl = IpGeoLocationService.class.getResource(CLASSPATH_XDB);
        if (resourceUrl == null) {
            return null;
        }
        long expectedSize = -1L;
        try {
            expectedSize = resourceUrl.openConnection().getContentLengthLong();
        } catch (Exception ignored) {
            // Proceed to extract when content length cannot be queried upfront.
        }
        Path target = Paths.get(System.getProperty("java.io.tmpdir"), "ownai-ip2region_v4.xdb");
        if (Files.isRegularFile(target) && expectedSize > 0 && Files.size(target) == expectedSize) {
            return target;
        }
        Path parent = target.getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }
        Path tempFile = Files.createTempFile(parent, "ownai-ip2region-", ".tmp");
        try (InputStream is = resourceUrl.openStream()) {
            Files.copy(is, tempFile, StandardCopyOption.REPLACE_EXISTING);
            Files.move(tempFile, target, StandardCopyOption.REPLACE_EXISTING);
            return target;
        } catch (Exception e) {
            Files.deleteIfExists(tempFile);
            if (Files.isRegularFile(target) && Files.size(target) > 0) {
                return target;
            }
            throw e;
        }
    }

    private InputStream openXdbStream() throws Exception {
        if (StringUtils.isNotBlank(externalXdbPath)) {
            Path path = Paths.get(externalXdbPath.trim());
            if (Files.isRegularFile(path)) {
                return Files.newInputStream(path);
            }
        }
        return IpGeoLocationService.class.getResourceAsStream(CLASSPATH_XDB);
    }

    private static String cleanToken(String value) {
        if (StringUtils.isBlank(value)) {
            return "";
        }
        String trimmed = value.trim();
        return "0".equals(trimmed) ? "" : trimmed;
    }

    private static String clamp(String value) {
        if (value == null) {
            return "";
        }
        return value.length() > MAX_FIELD_LEN ? value.substring(0, MAX_FIELD_LEN) : value;
    }

    @Getter
    public static final class GeoLocation {

        public static final GeoLocation UNKNOWN = new GeoLocation("未知", "", "");
        public static final GeoLocation INTRANET = new GeoLocation("内网", "", "");

        private final String country;
        private final String province;
        private final String city;

        public GeoLocation(String country, String province, String city) {
            this.country = StringUtils.defaultIfBlank(country, "未知");
            this.province = StringUtils.defaultString(province);
            this.city = StringUtils.defaultString(city);
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) {
                return true;
            }
            if (!(o instanceof GeoLocation)) {
                return false;
            }
            GeoLocation that = (GeoLocation) o;
            return Objects.equals(country, that.country)
                    && Objects.equals(province, that.province)
                    && Objects.equals(city, that.city);
        }

        @Override
        public int hashCode() {
            return Objects.hash(country, province, city);
        }

        @Override
        public String toString() {
            return "GeoLocation{" + "country='" + country + '\'' + ", province='" + province + '\''
                    + ", city='" + city + '\'' + '}';
        }
    }
}

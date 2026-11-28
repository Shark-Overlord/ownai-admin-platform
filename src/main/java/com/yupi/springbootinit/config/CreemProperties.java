package com.yupi.springbootinit.config;

import com.yupi.springbootinit.model.enums.MemberPlanTypeEnum;
import java.math.BigDecimal;
import lombok.Data;
import org.apache.commons.lang3.StringUtils;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Data
@Configuration
@ConfigurationProperties(prefix = "creem")
public class CreemProperties {

    private static final String DEFAULT_LIVE_BASE_URL = "https://api.creem.io";

    private static final String DEFAULT_TEST_BASE_URL = "https://test-api.creem.io";

    private boolean enabled = true;

    private String baseUrl = DEFAULT_LIVE_BASE_URL;

    private String apiKey = "";

    private String webhookSecret = "";

    private String frontendReturnUrl = "https://ownai.icu/pricing/payment-result";

    private int pendingOrderTimeoutMinutes = 30;

    private String monthProductId = "prod_5y7PPZnM6AgC9es8aUXuCg";

    private String yearProductId = "prod_6X3Uu9te4gXaFzGdcQSIH9";

    private String lifetimeProductId = "prod_1IZPVeX48NYWRD9vNCGrEN";

    private BigDecimal monthUsdPrice = new BigDecimal("9.00");

    private BigDecimal yearUsdPrice = new BigDecimal("39.00");

    private BigDecimal lifetimeUsdPrice = new BigDecimal("79.00");

    public boolean isConfigured() {
        return enabled && StringUtils.isNotBlank(apiKey);
    }

    public String resolveEffectiveBaseUrl() {
        String configured = StringUtils.trimToEmpty(baseUrl);
        if (StringUtils.isBlank(configured)) {
            configured = DEFAULT_LIVE_BASE_URL;
        }
        configured = StringUtils.removeEnd(configured, "/");
        if (DEFAULT_LIVE_BASE_URL.equalsIgnoreCase(configured)
                && StringUtils.trimToEmpty(apiKey).startsWith("creem_test_")) {
            return DEFAULT_TEST_BASE_URL;
        }
        return configured;
    }

    public String getProductIdForPlan(MemberPlanTypeEnum planType) {
        if (planType == null) {
            return null;
        }
        switch (planType) {
            case MONTH:
                return StringUtils.trimToNull(monthProductId);
            case YEAR:
                return StringUtils.trimToNull(yearProductId);
            case LIFETIME:
                return StringUtils.trimToNull(lifetimeProductId);
            default:
                return null;
        }
    }

    public BigDecimal getUsdPriceForPlan(MemberPlanTypeEnum planType) {
        if (planType == null) {
            return null;
        }
        switch (planType) {
            case MONTH:
                return monthUsdPrice;
            case YEAR:
                return yearUsdPrice;
            case LIFETIME:
                return lifetimeUsdPrice;
            default:
                return null;
        }
    }
}

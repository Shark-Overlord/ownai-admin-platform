package com.yupi.springbootinit.config;

import com.yupi.springbootinit.utils.NetUtils;
import jakarta.annotation.PostConstruct;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

/**
 * Binds trusted CDN / proxy CIDRs and origin secret configuration to {@link NetUtils}.
 */
@Configuration
public class TrustedProxyConfig {

    @Value("${ownai.network.trusted-proxy-cidrs:}")
    private String trustedProxyCidrs;

    @Value("${ownai.network.trusted-origin-secret:}")
    private String trustedOriginSecret;

    @PostConstruct
    void init() {
        List<String> cidrs = new ArrayList<>();
        if (trustedProxyCidrs != null && !trustedProxyCidrs.trim().isEmpty()) {
            for (String item : trustedProxyCidrs.split("[,\\s]+")) {
                String trimmed = item.trim();
                if (!trimmed.isEmpty()) {
                    cidrs.add(trimmed);
                }
            }
        }
        NetUtils.configureTrustedProxies(cidrs, trustedOriginSecret);
    }
}

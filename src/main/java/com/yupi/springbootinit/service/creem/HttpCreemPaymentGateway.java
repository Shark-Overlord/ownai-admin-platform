package com.yupi.springbootinit.service.creem;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.config.CreemProperties;
import com.yupi.springbootinit.exception.BusinessException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Locale;
import jakarta.annotation.Resource;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Component;

@Component
@Slf4j
public class HttpCreemPaymentGateway implements CreemPaymentGateway {

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Resource
    private CreemProperties creemProperties;

    @Override
    public CreemCheckoutSession createCheckout(CreemCheckoutCommand command) {
        if (!creemProperties.isConfigured()) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Overseas card payment is not configured yet");
        }
        try {
            ObjectNode payload = objectMapper.createObjectNode();
            payload.put("product_id", command.getProductId());
            payload.put("request_id", command.getOrderNo());
            if (StringUtils.isNotBlank(command.getSuccessUrl())) {
                payload.put("success_url", command.getSuccessUrl());
            }
            if (StringUtils.isNotBlank(command.getCustomerEmail()) && command.getCustomerEmail().contains("@")) {
                ObjectNode customer = payload.putObject("customer");
                customer.put("email", command.getCustomerEmail().trim());
            }
            ObjectNode metadata = payload.putObject("metadata");
            metadata.put("orderNo", command.getOrderNo());
            metadata.put("userId", String.valueOf(command.getUserId()));
            metadata.put("planType", command.getPlanType());

            String endpoint = creemProperties.resolveEffectiveBaseUrl() + "/v1/checkouts";
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .header("x-api-key", creemProperties.getApiKey().trim())
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload), StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Creem createCheckout failed with HTTP {}: {}", response.statusCode(), response.body());
                throw new BusinessException(ErrorCode.OPERATION_ERROR,
                        "Unable to start card checkout (provider status " + response.statusCode() + ")");
            }
            JsonNode root = objectMapper.readTree(response.body());
            String checkoutId = root.path("id").asText("");
            String checkoutUrl = root.path("checkout_url").asText("");
            if (StringUtils.isAnyBlank(checkoutId, checkoutUrl)) {
                log.error("Creem createCheckout missing id or checkout_url: {}", response.body());
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "Invalid checkout session from payment provider");
            }
            return new CreemCheckoutSession(checkoutId, checkoutUrl);
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.error("Creem createCheckout request error for order {}", command.getOrderNo(), e);
            throw new BusinessException(ErrorCode.OPERATION_ERROR, "Unable to reach overseas payment gateway, please retry");
        }
    }

    @Override
    public CreemCheckoutQueryResult queryCheckout(String checkoutId) {
        CreemCheckoutQueryResult result = new CreemCheckoutQueryResult();
        result.setCheckoutId(checkoutId);
        if (!creemProperties.isConfigured() || StringUtils.isBlank(checkoutId)) {
            result.setRequestSuccess(false);
            result.setErrorMessage("Creem is not configured or checkoutId is missing");
            return result;
        }
        try {
            String endpoint = creemProperties.resolveEffectiveBaseUrl() + "/v1/checkouts?checkout_id="
                    + URLEncoder.encode(checkoutId.trim(), StandardCharsets.UTF_8.name());
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(12))
                    .header("Accept", "application/json")
                    .header("x-api-key", creemProperties.getApiKey().trim())
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                result.setRequestSuccess(false);
                result.setErrorMessage("Creem query HTTP " + response.statusCode());
                return result;
            }
            JsonNode root = objectMapper.readTree(response.body());
            result.setRequestSuccess(true);
            result.setCheckoutId(StringUtils.defaultIfBlank(root.path("id").asText(null), checkoutId));
            String checkoutStatus = root.path("status").asText("");
            result.setStatus(checkoutStatus);
            result.setProductId(extractProductId(root));
            result.setOrderNo(extractOrderNo(root));

            JsonNode orderNode = root.path("order");
            boolean orderPaid = orderNode.isMissingNode() || orderNode.isNull()
                    || "paid".equalsIgnoreCase(orderNode.path("status").asText(""))
                    || "completed".equalsIgnoreCase(orderNode.path("status").asText(""));
            result.setPaid("completed".equalsIgnoreCase(checkoutStatus) && orderPaid);
            return result;
        } catch (Exception e) {
            log.warn("Creem queryCheckout failed for {}", checkoutId, e);
            result.setRequestSuccess(false);
            result.setErrorMessage("Temporary error querying payment status");
            return result;
        }
    }

    @Override
    public boolean verifyWebhookSignature(byte[] rawBody, String signatureHeader) {
        String secret = StringUtils.trimToEmpty(creemProperties.getWebhookSecret());
        String provided = StringUtils.trimToEmpty(signatureHeader).toLowerCase(Locale.ROOT);
        if (StringUtils.isAnyBlank(secret, provided) || rawBody == null) {
            return false;
        }
        if (provided.startsWith("sha256=")) {
            provided = provided.substring("sha256=".length());
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(rawBody);
            String computed = toHex(digest);
            return MessageDigest.isEqual(
                    computed.getBytes(StandardCharsets.UTF_8),
                    provided.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            log.error("Failed to verify Creem webhook signature", e);
            return false;
        }
    }

    public static String extractProductId(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        JsonNode productNode = node.get("product");
        if (productNode != null) {
            if (productNode.isTextual()) {
                return productNode.asText();
            }
            if (productNode.isObject() && productNode.hasNonNull("id")) {
                return productNode.get("id").asText();
            }
        }
        if (node.hasNonNull("product_id")) {
            return node.get("product_id").asText();
        }
        JsonNode orderNode = node.get("order");
        if (orderNode != null && orderNode.isObject()) {
            if (orderNode.hasNonNull("product") && orderNode.get("product").isTextual()) {
                return orderNode.get("product").asText();
            }
            if (orderNode.hasNonNull("product_id")) {
                return orderNode.get("product_id").asText();
            }
        }
        return null;
    }

    public static String extractOrderNo(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        JsonNode metadata = node.get("metadata");
        if (metadata != null && metadata.isObject() && metadata.hasNonNull("orderNo")) {
            String fromMeta = metadata.get("orderNo").asText("");
            if (StringUtils.isNotBlank(fromMeta)) {
                return fromMeta;
            }
        }
        if (node.hasNonNull("request_id")) {
            String reqId = node.get("request_id").asText("");
            if (StringUtils.isNotBlank(reqId)) {
                return reqId;
            }
        }
        return null;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }
}

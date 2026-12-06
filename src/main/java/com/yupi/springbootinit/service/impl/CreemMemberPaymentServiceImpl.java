package com.yupi.springbootinit.service.impl;

import cn.hutool.core.util.IdUtil;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.config.CreemProperties;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.exception.ThrowUtils;
import com.yupi.springbootinit.mapper.MemberOrderMapper;
import com.yupi.springbootinit.model.dto.member.MemberPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentResumeRequest;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.MemberLevelEnum;
import com.yupi.springbootinit.model.enums.MemberOrderTypeEnum;
import com.yupi.springbootinit.model.enums.MemberPlanTypeEnum;
import com.yupi.springbootinit.model.enums.OrderStatusEnum;
import com.yupi.springbootinit.model.vo.member.MemberPaymentCreateVO;
import com.yupi.springbootinit.model.vo.member.MemberPaymentStatusVO;
import com.yupi.springbootinit.service.CreemMemberPaymentService;
import com.yupi.springbootinit.service.MemberService;
import com.yupi.springbootinit.service.UserService;
import com.yupi.springbootinit.service.creem.CreemCheckoutCommand;
import com.yupi.springbootinit.service.creem.CreemCheckoutQueryResult;
import com.yupi.springbootinit.service.creem.CreemCheckoutSession;
import com.yupi.springbootinit.service.creem.CreemPaymentGateway;
import com.yupi.springbootinit.service.creem.HttpCreemPaymentGateway;
import java.io.UnsupportedEncodingException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import jakarta.annotation.Resource;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class CreemMemberPaymentServiceImpl implements CreemMemberPaymentService {

    public static final String PAYMENT_CHANNEL = "creem";

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Resource
    private MemberOrderMapper memberOrderMapper;

    @Resource
    private MemberService memberService;

    @Resource
    private UserService userService;

    @Resource
    private CreemProperties creemProperties;

    @Resource
    private CreemPaymentGateway creemPaymentGateway;

    @Resource
    private CreemMemberPaymentSettlementService settlementService;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MemberPaymentCreateVO createPayment(MemberPaymentCreateRequest request, User loginUser) {
        ThrowUtils.throwIf(request == null || loginUser == null, ErrorCode.PARAMS_ERROR);
        ThrowUtils.throwIf(StringUtils.isBlank(request.getRequestId()) || request.getRequestId().length() > 64,
                ErrorCode.PARAMS_ERROR, "requestId is required and must be within 64 characters");
        MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(request.getPlanType());
        ThrowUtils.throwIf(planType == null, ErrorCode.PARAMS_ERROR, "Invalid membership plan");
        ensureCreemConfigured();

        MemberOrder existing = memberOrderMapper.selectByPaymentRequestIdForUpdate(loginUser.getId(), request.getRequestId());
        if (existing != null) {
            ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(existing.getPaymentChannel())
                    || !StringUtils.equals(existing.getPlanType(), planType.getValue()),
                    ErrorCode.PARAMS_ERROR, "Payment request id is already in use");
            ThrowUtils.throwIf(!OrderStatusEnum.PENDING.getValue().equals(existing.getOrderStatus()),
                    ErrorCode.OPERATION_ERROR, "This payment request has already finished. Create a new request to buy again.");
            ThrowUtils.throwIf(isExpired(existing), ErrorCode.OPERATION_ERROR,
                    "This payment request has expired. Create a new request to buy again.");
            return createAndBindSession(existing, loginUser);
        }

        Date activeOrderCutoff = new Date(System.currentTimeMillis()
                - creemProperties.getPendingOrderTimeoutMinutes() * 60_000L);
        MemberOrder activePendingOrder = memberOrderMapper.selectActivePendingByUserForUpdate(loginUser.getId(),
                PAYMENT_CHANNEL, OrderStatusEnum.PENDING.getValue(), activeOrderCutoff);
        if (activePendingOrder != null) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR,
                    "An unfinished membership order exists: " + activePendingOrder.getOrderNo()
                            + ". Complete or cancel it before creating a new order.");
        }

        validatePlanChange(loginUser, planType);
        String productId = creemProperties.getProductIdForPlan(planType);
        BigDecimal usdPrice = creemProperties.getUsdPriceForPlan(planType);
        ThrowUtils.throwIf(StringUtils.isBlank(productId) || usdPrice == null || usdPrice.compareTo(BigDecimal.ZERO) <= 0,
                ErrorCode.OPERATION_ERROR, "Overseas membership plan is unavailable");

        Date now = new Date();
        MemberOrder order = new MemberOrder();
        order.setOrderNo("MEM" + IdUtil.getSnowflakeNextIdStr());
        order.setUserId(loginUser.getId());
        order.setMemberLevel(MemberLevelEnum.MEMBER.getValue());
        order.setPlanType(planType.getValue());
        order.setDurationDays(planType.isLifetime() ? 0 : planType.getDurationDays());
        order.setOrderType(MemberOrderTypeEnum.CASH.getValue());
        order.setOrderStatus(OrderStatusEnum.PENDING.getValue());
        order.setOrderAmount(usdPrice.setScale(2, RoundingMode.HALF_UP));
        order.setAmountMinor(order.getOrderAmount().movePointRight(2).longValueExact());
        order.setCurrency("USD");
        order.setPointsAmount(0);
        order.setPaymentChannel(PAYMENT_CHANNEL);
        order.setPaymentRequestId(request.getRequestId());
        order.setCreateTime(now);
        order.setUpdateTime(now);
        boolean saved = memberService.save(order);
        ThrowUtils.throwIf(!saved, ErrorCode.OPERATION_ERROR, "Failed to create membership order");

        return createAndBindSession(order, loginUser);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MemberPaymentCreateVO resumePayment(MemberPaymentResumeRequest request, User loginUser) {
        ThrowUtils.throwIf(request == null || loginUser == null || StringUtils.isBlank(request.getOrderNo()),
                ErrorCode.PARAMS_ERROR, "orderNo is required");
        ensureCreemConfigured();
        MemberOrder order = memberOrderMapper.selectByOrderNoForUpdate(request.getOrderNo());
        ThrowUtils.throwIf(order == null, ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        ThrowUtils.throwIf(!loginUser.getId().equals(order.getUserId()), ErrorCode.NO_AUTH_ERROR);
        ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(order.getPaymentChannel()), ErrorCode.PARAMS_ERROR,
                "This order is not a Creem payment");
        ThrowUtils.throwIf(!OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus()),
                ErrorCode.OPERATION_ERROR, "Only pending orders can be resumed");
        ThrowUtils.throwIf(isExpired(order), ErrorCode.OPERATION_ERROR,
                "This payment request has expired. Create a new request to buy again.");
        return createAndBindSession(order, loginUser);
    }

    @Override
    public MemberPaymentStatusVO getPaymentStatus(String orderNo, User loginUser) {
        ThrowUtils.throwIf(StringUtils.isBlank(orderNo) || loginUser == null, ErrorCode.PARAMS_ERROR);
        MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
        ThrowUtils.throwIf(order == null, ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        ThrowUtils.throwIf(!loginUser.getId().equals(order.getUserId()), ErrorCode.NO_AUTH_ERROR);
        ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(order.getPaymentChannel()), ErrorCode.PARAMS_ERROR,
                "This order is not a Creem payment");
        return refreshAndBuildPaymentStatus(order);
    }

    @Override
    public MemberPaymentStatusVO getPaymentStatusByResultToken(String orderNo, String resultToken) {
        ThrowUtils.throwIf(!verifyResultToken(orderNo, resultToken), ErrorCode.NO_AUTH_ERROR,
                "Payment result link is invalid or expired");
        MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
        ThrowUtils.throwIf(order == null || !PAYMENT_CHANNEL.equals(order.getPaymentChannel()),
                ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        return refreshAndBuildPaymentStatus(order);
    }

    @Override
    public boolean cancelPayment(String orderNo, User loginUser, boolean adminOperation) {
        ThrowUtils.throwIf(StringUtils.isBlank(orderNo), ErrorCode.PARAMS_ERROR);
        MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
        ThrowUtils.throwIf(order == null, ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(order.getPaymentChannel()), ErrorCode.PARAMS_ERROR,
                "This order is not a Creem payment");
        if (!adminOperation) {
            ThrowUtils.throwIf(loginUser == null || !loginUser.getId().equals(order.getUserId()), ErrorCode.NO_AUTH_ERROR);
        }
        ThrowUtils.throwIf(!OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus()),
                ErrorCode.OPERATION_ERROR, "Only pending orders can be cancelled");
        if (StringUtils.isNotBlank(order.getThirdPartyOrderNo()) && creemProperties.isConfigured()) {
            CreemCheckoutQueryResult queryResult = creemPaymentGateway.queryCheckout(order.getThirdPartyOrderNo());
            if (queryResult.isPaid()) {
                MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(order.getPlanType());
                settlementService.completeOrder(order.getOrderNo(), queryResult.getCheckoutId(),
                        queryResult.getProductId(), creemProperties.getProductIdForPlan(planType));
                throw new BusinessException(ErrorCode.OPERATION_ERROR, "Payment has completed and cannot be cancelled");
            }
        }
        return settlementService.markOrderClosed(orderNo, OrderStatusEnum.CANCELLED.getValue());
    }

    @Override
    public boolean processWebhook(byte[] rawBody, String signatureHeader) {
        if (!creemPaymentGateway.verifyWebhookSignature(rawBody, signatureHeader)) {
            return false;
        }
        try {
            JsonNode root = objectMapper.readTree(rawBody);
            String eventType = StringUtils.defaultIfBlank(
                    root.path("eventType").asText(null),
                    root.path("type").asText(""));
            if (!"checkout.completed".equalsIgnoreCase(eventType)) {
                // Valid signature on a non-target lifecycle event: acknowledge 200 without failing.
                return true;
            }
            JsonNode objectNode = root.path("object");
            String checkoutId = objectNode.path("id").asText("");
            String orderNo = HttpCreemPaymentGateway.extractOrderNo(objectNode);
            String productId = HttpCreemPaymentGateway.extractProductId(objectNode);
            if (StringUtils.isAnyBlank(checkoutId, orderNo)) {
                log.warn("Creem checkout.completed webhook missing checkoutId or orderNo: {}", new String(rawBody, StandardCharsets.UTF_8));
                return false;
            }
            MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
            if (order == null) {
                log.warn("Creem webhook order not found locally: {}", orderNo);
                return false;
            }
            MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(order.getPlanType());
            String expectedProductId = creemProperties.getProductIdForPlan(planType);
            return settlementService.completeOrder(orderNo, checkoutId, productId, expectedProductId);
        } catch (Exception e) {
            log.error("Failed to process Creem webhook payload", e);
            return false;
        }
    }

    private MemberPaymentCreateVO createAndBindSession(MemberOrder order, User loginUser) {
        MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(order.getPlanType());
        String productId = creemProperties.getProductIdForPlan(planType);
        ThrowUtils.throwIf(StringUtils.isBlank(productId), ErrorCode.OPERATION_ERROR, "Creem product is not configured");

        String resultToken = createResultToken(order.getOrderNo());
        String successUrl = buildSuccessReturnUrl(order.getOrderNo(), resultToken);

        CreemCheckoutCommand command = new CreemCheckoutCommand();
        command.setOrderNo(order.getOrderNo());
        command.setUserId(order.getUserId());
        command.setPlanType(order.getPlanType());
        command.setProductId(productId);
        command.setCustomerEmail(resolveCustomerEmail(loginUser));
        command.setSuccessUrl(successUrl);

        CreemCheckoutSession session = creemPaymentGateway.createCheckout(command);
        order.setThirdPartyOrderNo(session.getCheckoutId());
        order.setUpdateTime(new Date());
        memberService.updateById(order);

        MemberPaymentCreateVO vo = new MemberPaymentCreateVO();
        vo.setOrderNo(order.getOrderNo());
        vo.setPaymentChannel(PAYMENT_CHANNEL);
        vo.setCheckoutUrl(session.getCheckoutUrl());
        vo.setOrderStatus(order.getOrderStatus());
        vo.setExpiresAt(resolveExpiresAt(order));
        return vo;
    }

    private MemberPaymentStatusVO refreshAndBuildPaymentStatus(MemberOrder order) {
        CreemCheckoutQueryResult queryResult = null;
        if (OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus())
                && StringUtils.isNotBlank(order.getThirdPartyOrderNo())
                && creemProperties.isConfigured()) {
            queryResult = creemPaymentGateway.queryCheckout(order.getThirdPartyOrderNo());
            if (queryResult.isPaid()) {
                MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(order.getPlanType());
                String expectedProductId = creemProperties.getProductIdForPlan(planType);
                if (StringUtils.isBlank(queryResult.getOrderNo())
                        || StringUtils.equals(order.getOrderNo(), queryResult.getOrderNo())) {
                    settlementService.completeOrder(order.getOrderNo(), queryResult.getCheckoutId(),
                            queryResult.getProductId(), expectedProductId);
                }
            }
            order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", order.getOrderNo()));
        }

        MemberPaymentStatusVO response = new MemberPaymentStatusVO();
        response.setOrderNo(order.getOrderNo());
        response.setOrderStatus(order.getOrderStatus());
        response.setOrderType(order.getOrderType());
        response.setPointsAmount(order.getPointsAmount());
        response.setPaymentChannel(order.getPaymentChannel());
        response.setFailureReason(order.getFailureReason());
        if (OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus())
                && queryResult != null && !queryResult.isRequestSuccess()) {
            response.setFailureReason(queryResult.getErrorMessage());
        }
        response.setExpiresAt(resolveExpiresAt(order));
        User currentUser = userService.getById(order.getUserId());
        if (currentUser != null) {
            response.setPointBalance(currentUser.getPointBalance());
            response.setMemberPlanType(currentUser.getMemberPlanType());
            response.setMemberExpireTime(currentUser.getMemberExpireTime());
            response.setMemberActive(MemberLevelEnum.MEMBER.getValue().equals(currentUser.getMemberLevel())
                    && (currentUser.getMemberExpireTime() == null || currentUser.getMemberExpireTime().after(new Date())));
        }
        return response;
    }

    private String resolveCustomerEmail(User user) {
        if (user == null) {
            return null;
        }
        if (StringUtils.isNotBlank(user.getUserEmail()) && user.getUserEmail().contains("@")) {
            return user.getUserEmail().trim();
        }
        if (StringUtils.isNotBlank(user.getUserAccount()) && user.getUserAccount().contains("@")) {
            return user.getUserAccount().trim();
        }
        return null;
    }

    private String buildSuccessReturnUrl(String orderNo, String resultToken) {
        String baseUrl = StringUtils.defaultIfBlank(creemProperties.getFrontendReturnUrl(),
                "https://ownai.icu/pricing/payment-result");
        String separator = baseUrl.contains("?") ? "&" : "?";
        return baseUrl + separator
                + "orderNo=" + urlEncode(orderNo)
                + "&channel=" + PAYMENT_CHANNEL
                + "&resultToken=" + urlEncode(StringUtils.defaultString(resultToken));
    }

    private String urlEncode(String value) {
        try {
            return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException("UTF-8 encoding is unavailable", e);
        }
    }

    public String createResultToken(String orderNo) {
        long expiresAt = Instant.now().getEpochSecond() + 30 * 60L;
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString((orderNo + ":" + expiresAt).getBytes(StandardCharsets.UTF_8));
        String sig = Base64.getUrlEncoder().withoutPadding().encodeToString(signResultPayload(payload));
        return payload + "." + sig;
    }

    public boolean verifyResultToken(String orderNo, String token) {
        if (StringUtils.isAnyBlank(orderNo, token) || !creemProperties.isConfigured()) {
            return false;
        }
        String[] parts = token.split("\\.", -1);
        if (parts.length != 2) {
            return false;
        }
        try {
            byte[] expected = signResultPayload(parts[0]);
            byte[] actual = Base64.getUrlDecoder().decode(parts[1]);
            if (!MessageDigest.isEqual(expected, actual)) {
                return false;
            }
            String decoded = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            int idx = decoded.lastIndexOf(':');
            if (idx <= 0 || !orderNo.equals(decoded.substring(0, idx))) {
                return false;
            }
            long expiresAt = Long.parseLong(decoded.substring(idx + 1));
            return expiresAt >= Instant.now().getEpochSecond();
        } catch (RuntimeException e) {
            return false;
        }
    }

    private byte[] signResultPayload(String payload) {
        String material = "ownai:creem:payment-result:" + StringUtils.trimToEmpty(creemProperties.getApiKey());
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] key = sha.digest(material.getBytes(StandardCharsets.UTF_8));
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "Failed to sign Creem result token");
        }
    }

    private boolean isExpired(MemberOrder order) {
        Date expiresAt = resolveExpiresAt(order);
        return expiresAt != null && !expiresAt.after(new Date());
    }

    private Date resolveExpiresAt(MemberOrder order) {
        Date createdAt = order.getCreateTime();
        if (createdAt == null) {
            return null;
        }
        return new Date(createdAt.getTime() + creemProperties.getPendingOrderTimeoutMinutes() * 60_000L);
    }

    private void ensureCreemConfigured() {
        ThrowUtils.throwIf(!creemProperties.isConfigured(), ErrorCode.OPERATION_ERROR,
                "Overseas card checkout is pending merchant activation. Please switch to Alipay or try again shortly.");
    }

    private void validatePlanChange(User user, MemberPlanTypeEnum requestedPlan) {
        if (!MemberLevelEnum.MEMBER.getValue().equals(user.getMemberLevel())) {
            return;
        }
        MemberPlanTypeEnum currentPlan = MemberPlanTypeEnum.getEnumByValue(user.getMemberPlanType());
        boolean active = currentPlan != null && (currentPlan.isLifetime()
                || user.getMemberExpireTime() != null && user.getMemberExpireTime().after(new Date()));
        if (!active) {
            return;
        }
        if (currentPlan.isLifetime()) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR,
                    "Lifetime membership is already active; no renewal is required");
        }
        if (planRank(requestedPlan) < planRank(currentPlan)) {
            throw new BusinessException(ErrorCode.OPERATION_ERROR,
                    "An active membership cannot be downgraded; renew the current plan or choose a higher plan");
        }
    }

    private int planRank(MemberPlanTypeEnum planType) {
        if (planType == MemberPlanTypeEnum.MONTH) {
            return 1;
        }
        if (planType == MemberPlanTypeEnum.YEAR) {
            return 2;
        }
        return 3;
    }
}

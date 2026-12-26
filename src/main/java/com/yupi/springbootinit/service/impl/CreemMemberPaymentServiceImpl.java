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
import com.yupi.springbootinit.model.dto.member.CreemGuestPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentResumeRequest;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.MemberLevelEnum;
import com.yupi.springbootinit.model.enums.MemberOrderTypeEnum;
import com.yupi.springbootinit.model.enums.MemberPlanTypeEnum;
import com.yupi.springbootinit.model.enums.OrderStatusEnum;
import com.yupi.springbootinit.model.enums.UserRoleEnum;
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
import jakarta.annotation.Resource;
import java.io.UnsupportedEncodingException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Date;
import java.util.Deque;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class CreemMemberPaymentServiceImpl implements CreemMemberPaymentService {

    public static final String PAYMENT_CHANNEL = "creem";
    private static final String MODE_AUTH = "0";
    private static final String MODE_GUEST_AUTO_CLAIM = "1";
    private static final String MODE_GUEST_EXISTING = "2";
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final int GUEST_IP_MAX_PER_MINUTE = 10;
    private static final long GUEST_IP_WINDOW_MS = 60_000L;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ConcurrentHashMap<String, Deque<Long>> guestIpTimestamps = new ConcurrentHashMap<>();
    private final Set<String> emailedOrderNos = ConcurrentHashMap.newKeySet();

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

    @Autowired(required = false)
    private JavaMailSender javaMailSender;

    @Value("${spring.mail.username:}")
    private String mailFrom;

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
            return createAndBindSession(existing, loginUser, MODE_AUTH, request.getLocale());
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
        MemberOrder order = createPendingCreemOrder(loginUser.getId(), planType, request.getRequestId());
        return createAndBindSession(order, loginUser, MODE_AUTH, request.getLocale());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MemberPaymentCreateVO createGuestPayment(CreemGuestPaymentCreateRequest request, String clientIp) {
        ThrowUtils.throwIf(request == null, ErrorCode.PARAMS_ERROR, "Request body is required");
        enforceGuestIpRateLimit(clientIp);
        ThrowUtils.throwIf(StringUtils.isBlank(request.getRequestId()) || request.getRequestId().length() > 64,
                ErrorCode.PARAMS_ERROR, "requestId is required and must be within 64 characters");
        MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(request.getPlanType());
        ThrowUtils.throwIf(planType == null, ErrorCode.PARAMS_ERROR, "Invalid membership plan");
        String normalizedEmail = StringUtils.trimToEmpty(request.getCustomerEmail()).toLowerCase(Locale.ROOT);
        ThrowUtils.throwIf(!EMAIL_PATTERN.matcher(normalizedEmail).matches(),
                ErrorCode.PARAMS_ERROR, "Please enter a valid email address");
        ensureCreemConfigured();

        User targetUser = userService.findOrCreateGuestCheckoutUser(normalizedEmail);
        ThrowUtils.throwIf(targetUser == null || targetUser.getId() == null,
                ErrorCode.SYSTEM_ERROR, "Unable to prepare guest checkout account");
        String checkoutMode = isGuestAutoClaimEligible(targetUser) ? MODE_GUEST_AUTO_CLAIM : MODE_GUEST_EXISTING;
        String effectiveLocale = StringUtils.defaultIfBlank(request.getLocale(), "en-US");

        MemberOrder existing = memberOrderMapper.selectByPaymentRequestIdForUpdate(targetUser.getId(), request.getRequestId());
        if (existing != null) {
            ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(existing.getPaymentChannel())
                    || !StringUtils.equals(existing.getPlanType(), planType.getValue()),
                    ErrorCode.PARAMS_ERROR, "Payment request id is already in use");
            ThrowUtils.throwIf(!OrderStatusEnum.PENDING.getValue().equals(existing.getOrderStatus()),
                    ErrorCode.OPERATION_ERROR, "This payment request has already finished. Create a new request to buy again.");
            ThrowUtils.throwIf(isExpired(existing), ErrorCode.OPERATION_ERROR,
                    "This payment request has expired. Create a new request to buy again.");
            return createAndBindSession(existing, targetUser, checkoutMode, effectiveLocale);
        }

        Date activeOrderCutoff = new Date(System.currentTimeMillis()
                - creemProperties.getPendingOrderTimeoutMinutes() * 60_000L);
        MemberOrder activePendingOrder = memberOrderMapper.selectActivePendingByUserForUpdate(targetUser.getId(),
                PAYMENT_CHANNEL, OrderStatusEnum.PENDING.getValue(), activeOrderCutoff);
        if (activePendingOrder != null) {
            if (StringUtils.equals(activePendingOrder.getPlanType(), planType.getValue())) {
                return createAndBindSession(activePendingOrder, targetUser, checkoutMode, effectiveLocale);
            }
            if (StringUtils.isNotBlank(activePendingOrder.getThirdPartyOrderNo())) {
                CreemCheckoutQueryResult queryResult = creemPaymentGateway.queryCheckout(activePendingOrder.getThirdPartyOrderNo());
                if (queryResult != null && queryResult.isPaid()) {
                    MemberPlanTypeEnum prevPlan = MemberPlanTypeEnum.getEnumByValue(activePendingOrder.getPlanType());
                    settlementService.completeOrder(activePendingOrder.getOrderNo(), queryResult.getCheckoutId(),
                            queryResult.getProductId(), creemProperties.getProductIdForPlan(prevPlan));
                    throw new BusinessException(ErrorCode.OPERATION_ERROR,
                            "Your previous membership order already completed. Please sign in with your email.");
                }
            }
            settlementService.markOrderClosed(activePendingOrder.getOrderNo(), OrderStatusEnum.CANCELLED.getValue());
        }

        validatePlanChange(targetUser, planType);
        MemberOrder order = createPendingCreemOrder(targetUser.getId(), planType, request.getRequestId());
        return createAndBindSession(order, targetUser, checkoutMode, effectiveLocale);
    }

    private MemberOrder createPendingCreemOrder(Long userId, MemberPlanTypeEnum planType, String requestId) {
        String productId = creemProperties.getProductIdForPlan(planType);
        BigDecimal usdPrice = creemProperties.getUsdPriceForPlan(planType);
        ThrowUtils.throwIf(StringUtils.isBlank(productId) || usdPrice == null || usdPrice.compareTo(BigDecimal.ZERO) <= 0,
                ErrorCode.OPERATION_ERROR, "Overseas membership plan is unavailable");

        Date now = new Date();
        MemberOrder order = new MemberOrder();
        order.setOrderNo("MEM" + IdUtil.getSnowflakeNextIdStr());
        order.setUserId(userId);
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
        order.setPaymentRequestId(requestId);
        order.setCreateTime(now);
        order.setUpdateTime(now);
        boolean saved = memberService.save(order);
        ThrowUtils.throwIf(!saved, ErrorCode.OPERATION_ERROR, "Failed to create membership order");
        return order;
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
        return createAndBindSession(order, loginUser, MODE_AUTH, null);
    }

    @Override
    public MemberPaymentStatusVO getPaymentStatus(String orderNo, User loginUser) {
        ThrowUtils.throwIf(StringUtils.isBlank(orderNo) || loginUser == null, ErrorCode.PARAMS_ERROR);
        MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
        ThrowUtils.throwIf(order == null, ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        ThrowUtils.throwIf(!loginUser.getId().equals(order.getUserId()), ErrorCode.NO_AUTH_ERROR);
        ThrowUtils.throwIf(!PAYMENT_CHANNEL.equals(order.getPaymentChannel()), ErrorCode.PARAMS_ERROR,
                "This order is not a Creem payment");
        return refreshAndBuildPaymentStatus(order, MODE_AUTH);
    }

    @Override
    public MemberPaymentStatusVO getPaymentStatusByResultToken(String orderNo, String resultToken) {
        String checkoutMode = parseAndVerifyResultTokenMode(orderNo, resultToken);
        ThrowUtils.throwIf(checkoutMode == null, ErrorCode.NO_AUTH_ERROR,
                "Payment result link is invalid or expired");
        MemberOrder order = memberOrderMapper.selectOne(new QueryWrapper<MemberOrder>().eq("orderNo", orderNo));
        ThrowUtils.throwIf(order == null || !PAYMENT_CHANNEL.equals(order.getPaymentChannel()),
                ErrorCode.NOT_FOUND_ERROR, "Membership order not found");
        return refreshAndBuildPaymentStatus(order, checkoutMode);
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

    private MemberPaymentCreateVO createAndBindSession(MemberOrder order, User loginUser,
            String checkoutMode, String locale) {
        MemberPlanTypeEnum planType = MemberPlanTypeEnum.getEnumByValue(order.getPlanType());
        String productId = creemProperties.getProductIdForPlan(planType);
        ThrowUtils.throwIf(StringUtils.isBlank(productId), ErrorCode.OPERATION_ERROR, "Creem product is not configured");

        String resultToken = createResultToken(order.getOrderNo(), checkoutMode);
        String successUrl = buildSuccessReturnUrl(order.getOrderNo(), resultToken, locale);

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

    private MemberPaymentStatusVO refreshAndBuildPaymentStatus(MemberOrder order, String checkoutMode) {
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

            if (OrderStatusEnum.COMPLETED.getValue().equals(order.getOrderStatus())
                    && (MODE_GUEST_AUTO_CLAIM.equals(checkoutMode) || MODE_GUEST_EXISTING.equals(checkoutMode))) {
                String customerEmail = resolveCustomerEmail(currentUser);
                response.setAccountEmailMasked(maskEmail(customerEmail));
                if (MODE_GUEST_AUTO_CLAIM.equals(checkoutMode) && isGuestAutoClaimEligible(currentUser)) {
                    response.setGuestAccountCreated(Boolean.TRUE);
                    response.setAutoLoginUser(userService.buildLoginUserWithToken(currentUser));
                    sendGuestWelcomeEmailAsync(order.getOrderNo(), customerEmail, order.getPlanType(), true);
                } else {
                    response.setExistingAccountCredited(Boolean.TRUE);
                    sendGuestWelcomeEmailAsync(order.getOrderNo(), customerEmail, order.getPlanType(), false);
                }
            }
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

    private String buildSuccessReturnUrl(String orderNo, String resultToken, String locale) {
        String baseUrl = StringUtils.defaultIfBlank(creemProperties.getFrontendReturnUrl(),
                "https://ownai.icu/pricing/payment-result");
        boolean preferEn = StringUtils.isNotBlank(locale) && locale.toLowerCase(Locale.ROOT).startsWith("en");
        if (preferEn && baseUrl.contains("/pricing/payment-result") && !baseUrl.contains("/en/pricing/payment-result")) {
            baseUrl = baseUrl.replace("/pricing/payment-result", "/en/pricing/payment-result");
        }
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
        return createResultToken(orderNo, MODE_AUTH);
    }

    public String createResultToken(String orderNo, String checkoutMode) {
        long expiresAt = Instant.now().getEpochSecond() + 30 * 60L;
        String safeMode = StringUtils.defaultIfBlank(checkoutMode, MODE_AUTH);
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString((orderNo + ":" + expiresAt + ":" + safeMode).getBytes(StandardCharsets.UTF_8));
        String sig = Base64.getUrlEncoder().withoutPadding().encodeToString(signResultPayload(payload));
        return payload + "." + sig;
    }

    public boolean verifyResultToken(String orderNo, String token) {
        return parseAndVerifyResultTokenMode(orderNo, token) != null;
    }

    private String parseAndVerifyResultTokenMode(String orderNo, String token) {
        if (StringUtils.isAnyBlank(orderNo, token) || !creemProperties.isConfigured()) {
            return null;
        }
        String[] parts = token.split("\\.", -1);
        if (parts.length != 2) {
            return null;
        }
        try {
            byte[] expected = signResultPayload(parts[0]);
            byte[] actual = Base64.getUrlDecoder().decode(parts[1]);
            if (!MessageDigest.isEqual(expected, actual)) {
                return null;
            }
            String decoded = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
            String[] segments = decoded.split(":", -1);
            if (segments.length != 2 && segments.length != 3) {
                return null;
            }
            if (!orderNo.equals(segments[0])) {
                return null;
            }
            long expiresAt = Long.parseLong(segments[1]);
            if (expiresAt < Instant.now().getEpochSecond()) {
                return null;
            }
            if (segments.length == 3) {
                String mode = segments[2];
                if (!MODE_AUTH.equals(mode) && !MODE_GUEST_AUTO_CLAIM.equals(mode) && !MODE_GUEST_EXISTING.equals(mode)) {
                    return null;
                }
                return mode;
            }
            return MODE_AUTH;
        } catch (RuntimeException e) {
            return null;
        }
    }

    private boolean isGuestAutoClaimEligible(User user) {
        if (user == null) {
            return false;
        }
        String role = StringUtils.defaultIfBlank(user.getUserRole(), UserRoleEnum.USER.getValue());
        return UserRoleEnum.USER.getValue().equals(role)
                && user.getUserPassword() != null
                && user.getUserPassword().startsWith("!guest!")
                && StringUtils.isBlank(user.getGoogleSub())
                && StringUtils.isBlank(user.getGithubId());
    }

    private String maskEmail(String email) {
        if (StringUtils.isBlank(email) || !email.contains("@")) {
            return null;
        }
        int at = email.indexOf('@');
        String local = email.substring(0, at);
        String domain = email.substring(at);
        if (local.length() <= 2) {
            return local.charAt(0) + "***" + domain;
        }
        return local.substring(0, 2) + "***" + domain;
    }

    private void enforceGuestIpRateLimit(String clientIp) {
        String key = StringUtils.defaultIfBlank(clientIp, "unknown");
        long now = System.currentTimeMillis();
        Deque<Long> deque = guestIpTimestamps.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && now - deque.peekFirst() > GUEST_IP_WINDOW_MS) {
                deque.pollFirst();
            }
            if (deque.size() >= GUEST_IP_MAX_PER_MINUTE) {
                throw new BusinessException(ErrorCode.TOO_MANY_REQUESTS,
                        "Too many checkout requests. Please wait a minute and try again.");
            }
            deque.addLast(now);
        }
    }

    private void sendGuestWelcomeEmailAsync(String orderNo, String email, String planType, boolean isNewAccount) {
        if (javaMailSender == null || StringUtils.isBlank(mailFrom) || StringUtils.isBlank(email)) {
            return;
        }
        if (emailedOrderNos.size() > 10_000) {
            emailedOrderNos.clear();
        }
        if (!emailedOrderNos.add(orderNo)) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                SimpleMailMessage msg = new SimpleMailMessage();
                msg.setFrom(mailFrom);
                msg.setTo(email);
                msg.setSubject("Welcome to OwnAI Pro — Your Membership Is Active (" + orderNo + ")");
                String planLabel = "lifetime".equals(planType) ? "Lifetime Access"
                        : "year".equals(planType) ? "1-Year Pass" : "30-Day Pass";
                StringBuilder body = new StringBuilder();
                body.append("Hi,\n\n")
                        .append("Thank you for upgrading to OwnAI Pro (").append(planLabel).append(").\n")
                        .append("Order No: ").append(orderNo).append("\n\n");
                if (isNewAccount) {
                    body.append("We automatically created your OwnAI Pro account using ").append(email).append(".\n")
                            .append("Whenever you sign in on another device, open https://ownai.icu/en/auth/login ")
                            .append("and sign in using Email Verification Code, Google, or GitHub with this exact email.\n\n");
                } else {
                    body.append("Your OwnAI Pro pass has been credited directly to your existing account (").append(email).append(").\n")
                            .append("Sign in at https://ownai.icu/en/auth/login to access all 1,200+ assets and MCP tools.\n\n");
                }
                body.append("Quick links:\n")
                        .append("- Browse 1,200+ Visual References: https://ownai.icu/en/frontend-prompts\n")
                        .append("- Set up IDE MCP (`npx -y @ownaii/mcp-bridge --login`): https://ownai.icu/en/mcp/auth\n")
                        .append("- Support: xh1092968780@gmail.com\n");
                msg.setText(body.toString());
                javaMailSender.send(msg);
            } catch (Exception e) {
                log.warn("Best-effort guest welcome email failed for order {}: {}", orderNo, e.getMessage());
            }
        });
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

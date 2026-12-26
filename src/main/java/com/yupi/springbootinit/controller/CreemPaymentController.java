package com.yupi.springbootinit.controller;

import com.yupi.springbootinit.common.BaseResponse;
import com.yupi.springbootinit.common.ResultUtils;
import com.yupi.springbootinit.model.dto.member.CreemGuestPaymentCreateRequest;
import com.yupi.springbootinit.model.vo.member.MemberPaymentCreateVO;
import com.yupi.springbootinit.model.vo.member.MemberPaymentStatusVO;
import com.yupi.springbootinit.service.CreemMemberPaymentService;
import com.yupi.springbootinit.utils.NetUtils;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Creem overseas payment webhook, guest checkout & result status controller.
 * Webhook endpoint verifies HMAC-SHA256 `creem-signature` over raw bytes;
 * guest checkout allows unauthenticated overseas buyers to pay by email with IP rate limiting.
 */
@RestController
@RequestMapping("/payment/creem")
public class CreemPaymentController {

    @Resource
    private CreemMemberPaymentService creemMemberPaymentService;

    @PostMapping("/guest/create")
    public BaseResponse<MemberPaymentCreateVO> createGuestPayment(
            @RequestBody CreemGuestPaymentCreateRequest createRequest,
            HttpServletRequest request) {
        String clientIp = request != null ? NetUtils.getIpAddress(request) : "unknown";
        return ResultUtils.success(creemMemberPaymentService.createGuestPayment(createRequest, clientIp));
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Boolean>> handleWebhook(
            @RequestBody(required = false) byte[] rawBody,
            @RequestHeader(value = "creem-signature", required = false) String signature) {
        boolean handled = creemMemberPaymentService.processWebhook(rawBody, signature);
        if (!handled) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Collections.singletonMap("received", false));
        }
        return ResponseEntity.ok(Collections.singletonMap("received", true));
    }

    @GetMapping("/result/status")
    public BaseResponse<MemberPaymentStatusVO> getPaymentResultStatus(
            @RequestParam String orderNo,
            @RequestParam String resultToken) {
        return ResultUtils.success(creemMemberPaymentService.getPaymentStatusByResultToken(orderNo, resultToken));
    }
}

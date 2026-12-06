package com.yupi.springbootinit.service.impl;

import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.exception.ThrowUtils;
import com.yupi.springbootinit.mapper.MemberOrderMapper;
import com.yupi.springbootinit.model.entity.MemberOrder;
import com.yupi.springbootinit.model.enums.OrderStatusEnum;
import com.yupi.springbootinit.service.MemberService;
import java.util.Date;
import jakarta.annotation.Resource;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class CreemMemberPaymentSettlementService {

    @Resource
    private MemberOrderMapper memberOrderMapper;

    @Resource
    private MemberService memberService;

    @Transactional(rollbackFor = Exception.class)
    public boolean completeOrder(String orderNo, String checkoutId, String productId, String expectedProductId) {
        MemberOrder order = memberOrderMapper.selectByOrderNoForUpdate(orderNo);
        if (order == null || !"creem".equals(order.getPaymentChannel())) {
            return false;
        }
        if (OrderStatusEnum.COMPLETED.getValue().equals(order.getOrderStatus())) {
            return StringUtils.isBlank(order.getThirdPartyOrderNo())
                    || StringUtils.equals(order.getThirdPartyOrderNo(), checkoutId);
        }
        if (!OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus())
                || StringUtils.isBlank(checkoutId)
                || StringUtils.isBlank(expectedProductId)
                || !StringUtils.equals(productId, expectedProductId)) {
            log.error("Rejected Creem completion for order {}, local status {}, checkoutId {}, product {} (expected {})",
                    orderNo, order.getOrderStatus(), checkoutId, productId, expectedProductId);
            return false;
        }
        Date now = new Date();
        order.setOrderStatus(OrderStatusEnum.COMPLETED.getValue());
        order.setThirdPartyOrderNo(checkoutId);
        order.setFailureReason(null);
        order.setPayTime(now);
        order.setFinishTime(now);
        boolean updated = memberService.updateById(order);
        ThrowUtils.throwIf(!updated, ErrorCode.OPERATION_ERROR, "Failed to complete Creem membership order");
        memberService.activateMember(order.getUserId(), order.getPlanType(), order.getDurationDays());
        return true;
    }

    @Transactional(rollbackFor = Exception.class)
    public boolean markOrderClosed(String orderNo, String targetStatus) {
        MemberOrder order = memberOrderMapper.selectByOrderNoForUpdate(orderNo);
        if (order == null || !"creem".equals(order.getPaymentChannel())
                || !OrderStatusEnum.PENDING.getValue().equals(order.getOrderStatus())) {
            return false;
        }
        order.setOrderStatus(targetStatus);
        order.setFinishTime(new Date());
        return memberService.updateById(order);
    }
}

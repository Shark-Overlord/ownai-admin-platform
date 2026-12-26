package com.yupi.springbootinit.service;

import com.yupi.springbootinit.model.dto.member.CreemGuestPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentCreateRequest;
import com.yupi.springbootinit.model.dto.member.MemberPaymentResumeRequest;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.member.MemberPaymentCreateVO;
import com.yupi.springbootinit.model.vo.member.MemberPaymentStatusVO;

public interface CreemMemberPaymentService {

    MemberPaymentCreateVO createPayment(MemberPaymentCreateRequest request, User loginUser);

    MemberPaymentCreateVO createGuestPayment(CreemGuestPaymentCreateRequest request, String clientIp);

    MemberPaymentCreateVO resumePayment(MemberPaymentResumeRequest request, User loginUser);

    MemberPaymentStatusVO getPaymentStatus(String orderNo, User loginUser);

    MemberPaymentStatusVO getPaymentStatusByResultToken(String orderNo, String resultToken);

    boolean cancelPayment(String orderNo, User loginUser, boolean adminOperation);

    boolean processWebhook(byte[] rawBody, String signatureHeader);
}

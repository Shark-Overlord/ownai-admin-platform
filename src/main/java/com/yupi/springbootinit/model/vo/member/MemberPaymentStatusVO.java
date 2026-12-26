package com.yupi.springbootinit.model.vo.member;

import com.yupi.springbootinit.model.vo.LoginUserVO;
import java.io.Serializable;
import java.util.Date;
import lombok.Data;

@Data
public class MemberPaymentStatusVO implements Serializable {

    private String orderNo;

    private String orderStatus;
    private String orderType;
    private Integer pointsAmount;
    private Integer pointBalance;

    private String paymentChannel;

    private boolean memberActive;

    private String memberPlanType;

    private Date memberExpireTime;

    private String failureReason;

    private Date expiresAt;

    /** Masked buyer email shown on guest checkout completion. */
    private String accountEmailMasked;

    /** True when guest checkout provisioned a new account and auto-signed the buyer in. */
    private Boolean guestAccountCreated;

    /** True when guest checkout credited an already-registered account (requires manual sign-in). */
    private Boolean existingAccountCredited;

    /**
     * One-time auto-login payload returned ONLY after verified paid guest checkout
     * for a newly provisioned untouched guest account (never for pre-existing accounts).
     */
    private LoginUserVO autoLoginUser;

    private static final long serialVersionUID = 1L;
}

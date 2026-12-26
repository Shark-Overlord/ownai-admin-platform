package com.yupi.springbootinit.model.dto.member;

import java.io.Serializable;
import lombok.Data;

/**
 * Unauthenticated Creem guest checkout request.
 * Allows overseas visitors to pay directly with email without hitting a pre-checkout signup wall.
 */
@Data
public class CreemGuestPaymentCreateRequest implements Serializable {

    /** month, year, or lifetime */
    private String planType;

    /** Buyer email used for receipt, membership binding, and instant guest account provisioning. */
    private String customerEmail;

    /** Client-generated UUID for retry-safe idempotency (<= 64 chars). */
    private String requestId;

    /** Optional UI locale ("en-US" or "zh-CN") so Creem redirects back to the matching language route. */
    private String locale;

    private static final long serialVersionUID = 1L;
}

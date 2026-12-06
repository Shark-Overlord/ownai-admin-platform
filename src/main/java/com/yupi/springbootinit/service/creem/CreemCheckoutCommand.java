package com.yupi.springbootinit.service.creem;

import lombok.Data;

@Data
public class CreemCheckoutCommand {

    private String orderNo;

    private Long userId;

    private String planType;

    private String productId;

    private String customerEmail;

    private String successUrl;
}

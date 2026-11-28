package com.yupi.springbootinit.service.creem;

import lombok.Data;

@Data
public class CreemCheckoutQueryResult {

    private boolean requestSuccess;

    private boolean paid;

    private String status;

    private String checkoutId;

    private String productId;

    private String orderNo;

    private String errorMessage;
}

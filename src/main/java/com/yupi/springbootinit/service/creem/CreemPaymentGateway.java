package com.yupi.springbootinit.service.creem;

public interface CreemPaymentGateway {

    CreemCheckoutSession createCheckout(CreemCheckoutCommand command);

    CreemCheckoutQueryResult queryCheckout(String checkoutId);

    boolean verifyWebhookSignature(byte[] rawBody, String signatureHeader);
}

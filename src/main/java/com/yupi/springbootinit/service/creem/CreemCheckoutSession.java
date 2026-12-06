package com.yupi.springbootinit.service.creem;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreemCheckoutSession {

    private String checkoutId;

    private String checkoutUrl;
}

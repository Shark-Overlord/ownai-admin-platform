package com.yupi.springbootinit.model.dto.user;

import java.io.Serializable;
import lombok.Data;

@Data
public class GoogleLoginRequest implements Serializable {

    private String idToken;

    private static final long serialVersionUID = 1L;
}

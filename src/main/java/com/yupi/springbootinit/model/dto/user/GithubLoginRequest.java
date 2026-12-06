package com.yupi.springbootinit.model.dto.user;

import java.io.Serializable;
import lombok.Data;

@Data
public class GithubLoginRequest implements Serializable {

    private String code;

    private String redirectUri;

    private static final long serialVersionUID = 1L;
}

package com.yupi.springbootinit.model.vo.user;

import java.io.Serializable;
import lombok.Data;

@Data
public class OAuthClientConfigVO implements Serializable {

    private boolean googleEnabled;

    private String googleClientId;

    private boolean githubEnabled;

    private String githubClientId;

    private static final long serialVersionUID = 1L;
}

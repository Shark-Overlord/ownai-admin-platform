package com.yupi.springbootinit.service;

import com.yupi.springbootinit.model.vo.LoginUserVO;
import com.yupi.springbootinit.model.vo.user.OAuthClientConfigVO;

public interface OAuthLoginService {

    OAuthClientConfigVO getOAuthClientConfig();

    LoginUserVO loginWithGoogle(String idToken);

    LoginUserVO loginWithGithub(String code, String redirectUri);
}

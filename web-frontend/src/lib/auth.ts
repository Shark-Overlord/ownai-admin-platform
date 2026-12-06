import type {
  EmailCodeLoginRequest,
  LoginCaptchaResponse,
  LoginUserVO,
  OAuthClientConfig,
  UserEmailRegisterRequest,
  UserLoginRequest,
  UserRegisterRequest,
} from "@/lib/types";
import {
  clearPersistedLoginUser,
  getPersistedLoginUser,
  persistLoginUser,
  updatePersistedLoginUser,
} from "@/lib/auth-session";
import { getJson, postJson, RequestError } from "@/lib/request";

let cachedOAuthConfig: OAuthClientConfig | null = null;
let inflightOAuthConfig: Promise<OAuthClientConfig> | null = null;

export async function getOAuthClientConfig(): Promise<OAuthClientConfig> {
  if (cachedOAuthConfig) {
    return cachedOAuthConfig;
  }
  if (inflightOAuthConfig) {
    return inflightOAuthConfig;
  }
  inflightOAuthConfig = getJson<OAuthClientConfig>("/user/oauth/config", {
    includeAuthToken: false,
  })
    .then((result) => {
      if (result.code === 0 && result.data) {
        cachedOAuthConfig = result.data;
        return result.data;
      }
      return { googleEnabled: false, githubEnabled: false };
    })
    .catch(() => ({ googleEnabled: false, githubEnabled: false }))
    .finally(() => {
      inflightOAuthConfig = null;
    });
  return inflightOAuthConfig;
}

export async function registerUser(payload: UserRegisterRequest) {
  const result = await postJson<number>("/user/register", payload, {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "注册失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function registerUserByEmail(payload: UserEmailRegisterRequest) {
  const result = await postJson<number>("/user/register/email", payload, {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "邮箱注册失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function registerAndLoginByEmail(payload: UserEmailRegisterRequest) {
  const result = await postJson<LoginUserVO>("/user/register/email/auto-login", payload, {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "邮箱注册失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function sendRegisterEmailCode(userEmail: string) {
  const result = await postJson<boolean>(
    "/user/register/email/code",
    {
      userEmail,
    },
    {
      includeAuthToken: false,
    },
  );

  if (result.code !== 0) {
    throw new RequestError(result.message || "验证码发送失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function sendLoginEmailCode(userEmail: string) {
  const result = await postJson<boolean>(
    "/user/login/email/code",
    {
      userEmail,
    },
    {
      includeAuthToken: false,
    },
  );

  if (result.code !== 0) {
    throw new RequestError(result.message || "验证码发送失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function loginByEmailCode(payload: EmailCodeLoginRequest) {
  const result = await postJson<LoginUserVO>("/user/login/email", payload, {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "邮箱验证码登录失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function loginWithGoogleIdToken(idToken: string) {
  const result = await postJson<LoginUserVO>(
    "/user/login/google",
    { idToken },
    { includeAuthToken: false },
  );

  if (result.code !== 0) {
    throw new RequestError(result.message || "Google sign-in failed", {
      code: result.code,
    });
  }

  return result.data;
}

export async function loginWithGithubCode(code: string, redirectUri: string) {
  const result = await postJson<LoginUserVO>(
    "/user/login/github",
    { code, redirectUri },
    { includeAuthToken: false },
  );

  if (result.code !== 0) {
    throw new RequestError(result.message || "GitHub sign-in failed", {
      code: result.code,
    });
  }

  return result.data;
}

export async function getLoginCaptcha() {
  const result = await getJson<LoginCaptchaResponse>("/user/login/captcha", {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "验证码加载失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function loginUser(payload: UserLoginRequest) {
  const result = await postJson<LoginUserVO>("/user/login", payload, {
    includeAuthToken: false,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "登录失败，请稍后重试", {
      code: result.code,
    });
  }

  return result.data;
}

export async function logoutUser() {
  const result = await postJson<boolean>("/user/logout", {});

  if (result.code !== 0) {
    throw new RequestError(result.message || "Logout failed", {
      code: result.code,
    });
  }

  return result.data;
}

export {
  persistLoginUser,
  clearPersistedLoginUser,
  getPersistedLoginUser,
  updatePersistedLoginUser,
};

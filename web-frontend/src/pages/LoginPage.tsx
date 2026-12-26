import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "@/components/auth/AuthShell";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import {
  getLoginCaptcha,
  loginByEmailCode,
  loginUser,
  persistLoginUser,
  sendLoginEmailCode,
} from "@/lib/auth";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";
import type { LoginUserVO } from "@/lib/types";

interface LoginPageLocationState {
  redirectTo?: string;
}

type LoginTab = "emailCode" | "password";

const LOGIN_PAGE_COPY = {
  "en-US": {
    switchLabel: "New here?",
    switchCta: "Create account",
    title: "Sign in to OwnAI",
    subtitle: "Continue with one click or enter a 6-digit email verification code.",
    tabEmailCode: "Email Code",
    tabPassword: "Password",
    emailLabel: "Email address",
    emailPlaceholder: "you@example.com",
    emailCodeLabel: "Verification code",
    emailCodePlaceholder: "6-digit code",
    sendCode: "Send code",
    sendingCode: "Sending...",
    resendCode: "{seconds}s",
    emailRequired: "Please enter a valid email address",
    emailCodeRequired: "Please enter your email and the 6-digit code",
    codeSent: "Verification code sent — check your inbox (or spam folder).",
    emailAutoCreateHint: "New to OwnAI? Entering an email code automatically creates your account.",
    emailSubmit: "Continue with Email",
    accountLabel: "Account or Email",
    accountPlaceholder: "Enter your account or email",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    captchaLabel: "Verification code",
    captchaPlaceholder: "Enter code",
    captchaRefresh: "Refresh",
    captchaLoading: "Loading...",
    captchaLoadFailed: "Captcha failed to load, click to retry",
    accountPasswordRequired: "Please complete account, password, and verification code",
    success: "Signed in successfully, redirecting...",
    loginFailed: "Login failed",
    submitting: "Signing in...",
    submit: "Sign in",
    footerLabel: "Prefer password registration?",
    footerCta: "Create account with password",
    agreePrefix: "By continuing, you agree to the ",
    termsLabel: "Terms",
    privacyLabel: "Privacy Policy",
    rulesLabel: "Service Rules",
  },
  "zh-CN": {
    switchLabel: "偏好账号密码？",
    switchCta: "去注册",
    title: "欢迎来到 OwnAI",
    subtitle: "支持第三方一键登录，或输入邮箱验证码免密登录（未注册自动创建账号）。",
    tabEmailCode: "邮箱免密登录",
    tabPassword: "账号密码登录",
    emailLabel: "邮箱",
    emailPlaceholder: "name@example.com",
    emailCodeLabel: "邮箱验证码",
    emailCodePlaceholder: "请输入 6 位验证码",
    sendCode: "发送验证码",
    sendingCode: "发送中...",
    resendCode: "{seconds}s 后重发",
    emailRequired: "请输入正确的邮箱地址",
    emailCodeRequired: "请填写邮箱和验证码",
    codeSent: "验证码已发送，请查收邮件（若未收到请查看垃圾箱）",
    emailAutoCreateHint: "无需提前注册，验证邮箱即可直接登录或自动创建账号。",
    emailSubmit: "邮箱一键登录",
    accountLabel: "账号 / 邮箱",
    accountPlaceholder: "请输入账号或邮箱",
    passwordLabel: "密码",
    passwordPlaceholder: "请输入密码",
    captchaLabel: "图形验证码",
    captchaPlaceholder: "请输入验证码",
    captchaRefresh: "刷新",
    captchaLoading: "加载中...",
    captchaLoadFailed: "验证码加载失败，点击重试",
    accountPasswordRequired: "请填写账号、密码和验证码",
    success: "登录成功，正在跳转",
    loginFailed: "登录失败",
    submitting: "登录中...",
    submit: "登录",
    footerLabel: "想设置固定密码？",
    footerCta: "使用密码注册",
    agreePrefix: "登录或继续即表示您已阅读并同意",
    termsLabel: "《用户协议》",
    privacyLabel: "《隐私政策》",
    rulesLabel: "《服务规范》",
  },
} as const;

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function LoginPage() {
  const loginCaptchaRequired =
    import.meta.env.VITE_LOGIN_CAPTCHA_REQUIRED !== "false";
  const { locale } = usePreferredLocale();
  const copy = LOGIN_PAGE_COPY[locale];
  useDocumentMeta(
    locale === "en-US" ? "Sign in | OwnAI" : "登录｜OwnAI",
    locale === "en-US"
      ? "Sign in to OwnAI with Google, GitHub, or email verification code to access 1,200+ frontend visual references and DESIGN.md specs."
      : "登录 OwnAI 账号，解锁全站前端视觉参考、源码包与官方 MCP 助手。",
    { robots: "noindex, nofollow" },
  );
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<LoginTab>("emailCode");
  const [emailForm, setEmailForm] = useState({
    userEmail: "",
    emailCode: "",
  });
  const [isSendingEmailCode, setIsSendingEmailCode] = useState(false);
  const [emailCodeCountdown, setEmailCodeCountdown] = useState(0);

  const [form, setForm] = useState({
    captchaCode: "",
    userAccount: "",
    userPassword: "",
  });
  const [captcha, setCaptcha] = useState<{
    captchaId: string;
    imageSrc: string;
  } | null>(null);
  const [isCaptchaLoading, setIsCaptchaLoading] = useState(false);
  const [captchaError, setCaptchaError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const queryRedirect = new URLSearchParams(location.search).get("redirectTo");
  const safeQueryRedirect =
    queryRedirect && queryRedirect.startsWith("/") && !queryRedirect.startsWith("//")
      ? queryRedirect
      : "";
  const redirectTo =
    (location.state as LoginPageLocationState | null)?.redirectTo ||
    safeQueryRedirect ||
    "/";

  const registerTarget =
    redirectTo && redirectTo !== "/"
      ? `/auth/register?redirectTo=${encodeURIComponent(redirectTo)}`
      : "/auth/register";

  useEffect(() => {
    if (emailCodeCountdown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setEmailCodeCountdown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [emailCodeCountdown]);

  const loadCaptcha = async () => {
    setCaptchaError("");
    setIsCaptchaLoading(true);

    try {
      const captchaData = await getLoginCaptcha();
      const imageSrc =
        captchaData.imageUrl ||
        (captchaData.imageBase64?.startsWith("data:")
          ? captchaData.imageBase64
          : captchaData.imageBase64
            ? `data:image/png;base64,${captchaData.imageBase64}`
            : "");

      setCaptcha({
        captchaId: captchaData.captchaId,
        imageSrc,
      });
      setForm((current) => ({
        ...current,
        captchaCode: "",
      }));
    } catch (captchaLoadError) {
      setCaptcha(null);
      setCaptchaError(
        captchaLoadError instanceof Error
          ? captchaLoadError.message
          : copy.captchaLoadFailed,
      );
    } finally {
      setIsCaptchaLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "password" && loginCaptchaRequired && !captcha && !isCaptchaLoading) {
      void loadCaptcha();
    }
  }, [activeTab, loginCaptchaRequired]);

  const finishLoginRedirect = (_user: LoginUserVO, targetPath = redirectTo) => {
    setError("");
    setSuccess(copy.success);
    window.setTimeout(() => {
      navigate(targetPath, { replace: true });
    }, 500);
  };

  const handleSendEmailCode = async () => {
    setError("");
    setSuccess("");
    if (!isValidEmail(emailForm.userEmail)) {
      setError(copy.emailRequired);
      return;
    }
    try {
      setIsSendingEmailCode(true);
      await sendLoginEmailCode(emailForm.userEmail.trim());
      setEmailCodeCountdown(60);
      setSuccess(copy.codeSent);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : copy.loginFailed);
    } finally {
      setIsSendingEmailCode(false);
    }
  };

  const handleEmailCodeSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!isValidEmail(emailForm.userEmail) || !emailForm.emailCode.trim()) {
      setError(copy.emailCodeRequired);
      return;
    }
    try {
      setIsSubmitting(true);
      const user = await loginByEmailCode({
        userEmail: emailForm.userEmail.trim(),
        emailCode: emailForm.emailCode.trim(),
      });
      persistLoginUser(user);
      finishLoginRedirect(user);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : copy.loginFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (
      !form.userAccount.trim() ||
      !form.userPassword ||
      (loginCaptchaRequired && !form.captchaCode.trim())
    ) {
      setError(copy.accountPasswordRequired);
      return;
    }

    try {
      setIsSubmitting(true);
      const user = await loginUser({
        captchaCode: loginCaptchaRequired ? form.captchaCode.trim() : undefined,
        captchaId: loginCaptchaRequired ? captcha?.captchaId : undefined,
        userAccount: form.userAccount.trim(),
        userPassword: form.userPassword,
      });
      persistLoginUser({
        ...user,
        userAccount: form.userAccount.trim(),
      });
      finishLoginRedirect(user);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : copy.loginFailed);
      if (loginCaptchaRequired) {
        void loadCaptcha();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      switchLabel={copy.switchLabel}
      switchCta={copy.switchCta}
      switchTo={registerTarget}
    >
      <div className="mx-auto w-full max-w-[400px]">
        <div className="mb-6 space-y-2 text-left">
          <h2 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.04em] text-white leading-[1.2]">
            {copy.title}
          </h2>
          <p className="text-[13px] sm:text-[14px] text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        <OAuthButtons
          redirectTo={redirectTo}
          onSuccess={finishLoginRedirect}
          onError={(msg) => {
            setSuccess("");
            setError(msg);
          }}
        />

        <div className="mb-5 grid grid-cols-2 rounded-[10px] border border-white/10 bg-white/[0.03] p-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab("emailCode");
              setError("");
            }}
            className={`h-9 rounded-[7px] text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === "emailCode"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {copy.tabEmailCode}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("password");
              setError("");
            }}
            className={`h-9 rounded-[7px] text-[13px] font-medium transition-colors cursor-pointer ${
              activeTab === "password"
                ? "bg-white text-black shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            {copy.tabPassword}
          </button>
        </div>

        {activeTab === "emailCode" ? (
          <form className="space-y-4" onSubmit={handleEmailCodeSubmit}>
            <label className="block">
              <span className="mb-2 block text-[13px] font-medium text-zinc-200">
                {copy.emailLabel}
              </span>
              <input
                type="email"
                autoComplete="email"
                value={emailForm.userEmail}
                onChange={(event) =>
                  setEmailForm((current) => ({
                    ...current,
                    userEmail: event.target.value,
                  }))
                }
                placeholder={copy.emailPlaceholder}
                className="h-11 w-full rounded-[10px] border border-white/12 bg-white/[0.04] px-3.5 text-[14px] text-white outline-none transition-all duration-150 placeholder:text-zinc-500 focus:border-white/35 focus:bg-white/[0.06] focus:ring-2 focus:ring-white/10"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-[13px] font-medium text-zinc-200">
                {copy.emailCodeLabel}
              </span>
              <div className="grid grid-cols-[minmax(0,1fr)_116px] gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={emailForm.emailCode}
                  onChange={(event) =>
                    setEmailForm((current) => ({
                      ...current,
                      emailCode: event.target.value,
                    }))
                  }
                  placeholder={copy.emailCodePlaceholder}
                  className="h-11 w-full rounded-[10px] border border-white/12 bg-white/[0.04] px-3.5 text-[14px] text-white outline-none transition-all duration-150 placeholder:text-zinc-500 focus:border-white/35 focus:bg-white/[0.06] focus:ring-2 focus:ring-white/10"
                />
                <button
                  type="button"
                  onClick={handleSendEmailCode}
                  disabled={isSendingEmailCode || emailCodeCountdown > 0}
                  className="flex h-11 cursor-pointer items-center justify-center rounded-[10px] border border-white/12 bg-white/[0.05] px-2 text-[12px] font-medium text-zinc-200 transition-colors hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSendingEmailCode
                    ? copy.sendingCode
                    : emailCodeCountdown > 0
                      ? copy.resendCode.replace("{seconds}", String(emailCodeCountdown))
                      : copy.sendCode}
                </button>
              </div>
            </label>

            <p className="text-[12px] leading-relaxed text-zinc-500">
              {copy.emailAutoCreateHint}
            </p>

            {error ? (
              <p className="rounded-[10px] border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-[13px] leading-5 text-rose-300">
                {error}
              </p>
            ) : null}

            {success ? (
              <p className="rounded-[10px] border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-[13px] leading-5 text-emerald-300">
                {success}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 w-full cursor-pointer rounded-[10px] bg-white text-[14px] font-semibold tracking-tight text-black shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? copy.submitting : copy.emailSubmit}
            </button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={handlePasswordSubmit}>
            <label className="block">
              <span className="mb-2 block text-[13px] font-medium text-zinc-200">
                {copy.accountLabel}
              </span>
              <input
                type="text"
                autoComplete="username"
                value={form.userAccount}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    userAccount: event.target.value,
                  }))
                }
                placeholder={copy.accountPlaceholder}
                className="h-11 w-full rounded-[10px] border border-white/12 bg-white/[0.04] px-3.5 text-[14px] text-white outline-none transition-all duration-150 placeholder:text-zinc-500 focus:border-white/35 focus:bg-white/[0.06] focus:ring-2 focus:ring-white/10"
              />
            </label>

            <label className="block">
              <div className="mb-2 flex items-center justify-between gap-4">
                <span className="text-[13px] font-medium text-zinc-200">
                  {copy.passwordLabel}
                </span>
              </div>
              <input
                type="password"
                autoComplete="current-password"
                value={form.userPassword}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    userPassword: event.target.value,
                  }))
                }
                placeholder={copy.passwordPlaceholder}
                className="h-11 w-full rounded-[10px] border border-white/12 bg-white/[0.04] px-3.5 text-[14px] text-white outline-none transition-all duration-150 placeholder:text-zinc-500 focus:border-white/35 focus:bg-white/[0.06] focus:ring-2 focus:ring-white/10"
              />
            </label>

            {loginCaptchaRequired ? (
              <label className="block">
                <span className="mb-2 block text-[13px] font-medium text-zinc-200">
                  {copy.captchaLabel}
                </span>
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-2.5">
                  <input
                    type="text"
                    autoComplete="one-time-code"
                    value={form.captchaCode}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        captchaCode: event.target.value,
                      }))
                    }
                    placeholder={copy.captchaPlaceholder}
                    className="h-11 w-full rounded-[10px] border border-white/12 bg-white/[0.04] px-3.5 text-[14px] text-white outline-none transition-all duration-150 placeholder:text-zinc-500 focus:border-white/35 focus:bg-white/[0.06] focus:ring-2 focus:ring-white/10"
                  />
                  <button
                    type="button"
                    onClick={loadCaptcha}
                    disabled={isCaptchaLoading}
                    className="flex h-11 cursor-pointer items-center justify-center overflow-hidden rounded-[10px] border border-white/12 bg-white/[0.04] text-[12px] font-medium text-zinc-300 transition-colors hover:border-white/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {captcha?.imageSrc ? (
                      <img
                        src={captcha.imageSrc}
                        alt={copy.captchaRefresh}
                        className="h-full w-full object-cover"
                      />
                    ) : isCaptchaLoading ? (
                      copy.captchaLoading
                    ) : (
                      copy.captchaRefresh
                    )}
                  </button>
                </div>
                {captchaError ? (
                  <button
                    type="button"
                    onClick={loadCaptcha}
                    className="mt-1.5 text-left text-[12px] text-rose-400"
                  >
                    {copy.captchaLoadFailed}
                  </button>
                ) : null}
              </label>
            ) : null}

            {error ? (
              <p className="rounded-[10px] border border-rose-500/20 bg-rose-500/10 px-3.5 py-2.5 text-[13px] leading-5 text-rose-300">
                {error}
              </p>
            ) : null}

            {success ? (
              <p className="rounded-[10px] border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-[13px] leading-5 text-emerald-300">
                {success}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 w-full cursor-pointer rounded-[10px] bg-white text-[14px] font-semibold tracking-tight text-black shadow-md transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? copy.submitting : copy.submit}
            </button>
          </form>
        )}

        <p className="mt-4 text-center text-[11px] leading-relaxed text-zinc-500">
          {copy.agreePrefix}
          <Link to="/legal/terms" className="text-zinc-300 underline underline-offset-2 hover:text-white">
            {copy.termsLabel}
          </Link>
          {", "}
          <Link to="/legal/privacy" className="text-zinc-300 underline underline-offset-2 hover:text-white">
            {copy.privacyLabel}
          </Link>
          {locale === "zh-CN" ? "" : ", "}
          <Link to="/legal/service-rules" className="text-zinc-300 underline underline-offset-2 hover:text-white">
            {copy.rulesLabel}
          </Link>
        </p>

        <p className="mt-5 text-center text-[13px] text-zinc-400">
          {copy.footerLabel}{" "}
          <Link
            to={registerTarget}
            className="font-medium text-white underline underline-offset-4 transition-opacity hover:opacity-80"
          >
            {copy.footerCta}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

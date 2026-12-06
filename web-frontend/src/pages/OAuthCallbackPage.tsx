import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "@/components/auth/AuthShell";
import { GITHUB_OAUTH_STATE_STORAGE_KEY } from "@/components/auth/OAuthButtons";
import { loginWithGithubCode, persistLoginUser } from "@/lib/auth";
import { usePreferredLocale } from "@/lib/locale";

function sanitizeRedirectTarget(value?: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }
  return value;
}

export function OAuthCallbackPage() {
  const { locale } = usePreferredLocale();
  const isZh = locale === "zh-CN";
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    const params = new URLSearchParams(location.search);
    const oauthError = params.get("error_description") || params.get("error");
    if (oauthError) {
      setError(
        isZh
          ? `GitHub 授权已取消或失败：${oauthError}`
          : `GitHub authorization was canceled or failed: ${oauthError}`,
      );
      return;
    }

    const code = params.get("code")?.trim();
    const returnedState = params.get("state")?.trim();
    if (!code || !returnedState) {
      setError(isZh ? "缺少 GitHub 授权参数，请重新登录。" : "Missing GitHub authorization parameters.");
      return;
    }

    let redirectTo = "/";
    try {
      const storedRaw = sessionStorage.getItem(GITHUB_OAUTH_STATE_STORAGE_KEY);
      sessionStorage.removeItem(GITHUB_OAUTH_STATE_STORAGE_KEY);
      if (!storedRaw) {
        setError(isZh ? "登录状态已失效，请重新发起 GitHub 登录。" : "Login session expired. Please try signing in again.");
        return;
      }
      const parsed = JSON.parse(storedRaw) as { state?: string; redirectTo?: string; ts?: number };
      if (!parsed.state || parsed.state !== returnedState) {
        setError(isZh ? "安全校验未通过，请重新发起 GitHub 登录。" : "Security state mismatch. Please try again.");
        return;
      }
      redirectTo = sanitizeRedirectTarget(parsed.redirectTo);
    } catch {
      setError(isZh ? "无法校验登录状态，请重新登录。" : "Failed to verify login session state.");
      return;
    }

    const redirectUri = `${window.location.origin}/auth/callback/github`;
    void loginWithGithubCode(code, redirectUri)
      .then((user) => {
        persistLoginUser(user);
        navigate(redirectTo, { replace: true });
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : isZh
              ? "GitHub 登录失败，请重试"
              : "GitHub sign-in failed, please try again",
        );
      });
  }, [isZh, location.search, navigate]);

  return (
    <AuthShell
      switchLabel={isZh ? "返回登录页" : "Need another way?"}
      switchCta={isZh ? "重新登录" : "Sign in"}
      switchTo="/auth/login"
    >
      <div className="mx-auto w-full max-w-[400px] space-y-5 text-left">
        <h2 className="text-[26px] font-semibold tracking-[-0.03em] text-white">
          {error
            ? isZh
              ? "GitHub 登录未完成"
              : "GitHub Sign-In Issue"
            : isZh
              ? "正在完成 GitHub 登录..."
              : "Completing GitHub Sign-In..."}
        </h2>

        {!error ? (
          <div className="flex items-center gap-3 rounded-[10px] border border-white/12 bg-white/[0.04] px-4 py-3.5 text-[14px] text-zinc-300">
            <LoaderCircle size={18} className="animate-spin text-white" />
            <span>
              {isZh
                ? "正在同步账号信息并跳转回原页面..."
                : "Syncing your OwnAI account and redirecting you back..."}
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="rounded-[10px] border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-[13px] leading-5 text-rose-300">
              {error}
            </p>
            <Link
              to="/auth/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-white px-4 text-[14px] font-semibold text-black transition-opacity hover:opacity-90"
            >
              {isZh ? "返回登录页重试" : "Back to Sign in"}
            </Link>
          </div>
        )}
      </div>
    </AuthShell>
  );
}

import { useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import {
  getOAuthClientConfig,
  loginWithGoogleIdToken,
  persistLoginUser,
} from "@/lib/auth";
import { usePreferredLocale } from "@/lib/locale";
import type { LoginUserVO, OAuthClientConfig } from "@/lib/types";

interface OAuthButtonsProps {
  redirectTo: string;
  onSuccess: (user: LoginUserVO, targetPath: string) => void;
  onError: (message: string) => void;
}

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdApi {
  initialize: (options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: "popup" | "redirect";
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      width?: number;
      locale?: string;
    },
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdApi;
      };
    };
  }
}

export const GITHUB_OAUTH_STATE_STORAGE_KEY = "ownai-github-oauth-state";

const GIS_SCRIPT_ID = "ownai-google-gsi-script";

let gsiScriptPromise: Promise<void> | null = null;
let loadedGsiLang: string | null = null;

function loadGoogleIdentityScript(hl: string): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser only"));
  }
  if (window.google?.accounts?.id && loadedGsiLang === hl) {
    return Promise.resolve();
  }
  if (gsiScriptPromise && loadedGsiLang === hl) {
    return gsiScriptPromise;
  }
  const existing = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
  if (existing && loadedGsiLang !== hl) {
    existing.remove();
    gsiScriptPromise = null;
  }
  loadedGsiLang = hl;
  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.id = GIS_SCRIPT_ID;
    script.src = `https://accounts.google.com/gsi/client?hl=${encodeURIComponent(hl)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      loadedGsiLang = null;
      reject(new Error("Failed to load Google sign-in script"));
    };
    document.head.appendChild(script);
  });
  return gsiScriptPromise;
}

function generateOAuthState() {
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") || String(Date.now());
}

export function OAuthButtons({ redirectTo, onSuccess, onError }: OAuthButtonsProps) {
  const { locale } = usePreferredLocale();
  const isZh = locale === "zh-CN";
  const [config, setConfig] = useState<OAuthClientConfig | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [githubBusy, setGithubBusy] = useState(false);
  const [googleButtonReady, setGoogleButtonReady] = useState(false);
  const googleContainerRef = useRef<HTMLDivElement | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const redirectRef = useRef(redirectTo);

  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;
  redirectRef.current = redirectTo;

  useEffect(() => {
    let active = true;
    void getOAuthClientConfig().then((nextConfig) => {
      if (active) {
        setConfig(nextConfig);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config?.googleEnabled || !config.googleClientId) {
      return;
    }
    let cancelled = false;
    const renderGoogleButton = async () => {
      try {
        await loadGoogleIdentityScript(isZh ? "zh-CN" : "en");
        if (cancelled || !googleContainerRef.current) {
          return;
        }
        const gsi = window.google?.accounts?.id;
        if (!gsi) {
          return;
        }
        gsi.initialize({
          client_id: config.googleClientId!,
          ux_mode: "popup",
          callback: async (response) => {
            if (!response.credential) {
              onErrorRef.current(
                isZh ? "未获取到 Google 登录凭证" : "Google did not return a valid credential",
              );
              return;
            }
            try {
              setGoogleBusy(true);
              const user = await loginWithGoogleIdToken(response.credential);
              persistLoginUser(user);
              onSuccessRef.current(user, redirectRef.current);
            } catch (err) {
              onErrorRef.current(
                err instanceof Error
                  ? err.message
                  : isZh
                    ? "Google 登录失败"
                    : "Google sign-in failed",
              );
            } finally {
              setGoogleBusy(false);
            }
          },
        });
        const width = Math.max(
          260,
          Math.min(400, Math.round(googleContainerRef.current.getBoundingClientRect().width || 380)),
        );
        googleContainerRef.current.innerHTML = "";
        gsi.renderButton(googleContainerRef.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width,
          locale: isZh ? "zh_CN" : "en",
        });
        setGoogleButtonReady(true);
      } catch {
        setGoogleButtonReady(false);
      }
    };
    void renderGoogleButton();
    return () => {
      cancelled = true;
    };
  }, [config?.googleClientId, config?.googleEnabled, isZh]);

  const handleGithubClick = () => {
    if (!config?.githubEnabled || !config.githubClientId || githubBusy || googleBusy) {
      return;
    }
    setGithubBusy(true);
    const state = generateOAuthState();
    try {
      sessionStorage.setItem(
        GITHUB_OAUTH_STATE_STORAGE_KEY,
        JSON.stringify({
          state,
          redirectTo: redirectRef.current,
          ts: Date.now(),
        }),
      );
    } catch {
      // Ignore storage error; backend still verifies code.
    }
    const redirectUri = `${window.location.origin}/auth/callback/github`;
    const params = new URLSearchParams({
      client_id: config.githubClientId,
      redirect_uri: redirectUri,
      scope: "read:user user:email",
      state,
    });
    window.location.href = `https://github.com/login/oauth/authorize?${params.toString()}`;
  };

  if (!config || (!config.googleEnabled && !config.githubEnabled)) {
    return null;
  }

  return (
    <div className="mb-5 space-y-2.5">
      {config.googleEnabled ? (
        <div className="relative min-h-[44px] w-full">
          <div
            ref={googleContainerRef}
            className="flex min-h-[44px] w-full items-center justify-center overflow-hidden rounded-[10px]"
          />
          {(!googleButtonReady || googleBusy) ? (
            <div className="pointer-events-none absolute inset-0 flex h-11 items-center justify-center gap-2 rounded-[10px] border border-white/15 bg-white/[0.06] text-[13px] font-medium text-zinc-200 backdrop-blur-sm">
              <LoaderCircle size={15} className="animate-spin" />
              <span>
                {googleBusy
                  ? isZh
                    ? "正在完成 Google 登录..."
                    : "Signing in with Google..."
                  : isZh
                    ? "正在加载 Google 登录..."
                    : "Loading Google Sign-In..."}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {config.githubEnabled ? (
        <button
          type="button"
          onClick={handleGithubClick}
          disabled={githubBusy || googleBusy}
          className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-[10px] border border-white/15 bg-white/[0.07] px-4 text-[14px] font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {githubBusy ? (
            <LoaderCircle size={16} className="animate-spin" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current" aria-hidden="true">
              <path d="M12 1.27a11 11 0 0 0-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.67.07-.67 1.1.08 1.67 1.13 1.67 1.13.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.69-1.45-2.42-.27-4.96-1.21-4.96-5.4 0-1.19.42-2.16 1.12-2.92-.11-.28-.49-1.4.11-2.9 0 0 .92-.3 3 1.12a10.4 10.4 0 0 1 5.46 0c2.08-1.42 3-1.12 3-1.12.6 1.5.22 2.62.11 2.9.7.76 1.12 1.73 1.12 2.92 0 4.2-2.54 5.12-4.97 5.39.39.34.74 1.01.74 2.04v3.02c0 .29.19.63.74.52A11 11 0 0 0 12 1.27Z" />
            </svg>
          )}
          <span>{isZh ? "使用 GitHub 一键继续" : "Continue with GitHub"}</span>
        </button>
      ) : null}

      <div className="relative flex items-center py-2">
        <div className="h-px flex-1 bg-white/10" />
        <span className="px-3 text-[11px] font-medium tracking-[0.14em] text-zinc-500 uppercase">
          {isZh ? "或使用邮箱" : "OR EMAIL"}
        </span>
        <div className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}

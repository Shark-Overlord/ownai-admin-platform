import { useEffect, useState } from "react";

export type AppLocale = "en-US" | "zh-CN";

const LOCALE_STORAGE_KEY = "ownai:preferred-locale";
const LOCALE_EVENT = "ownai:locale-changed";

function detectUrlLocale(): AppLocale | null {
  if (typeof window === "undefined") {
    return null;
  }
  const pathname = window.location.pathname || "";
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    return "en-US";
  }
  try {
    const langParam = new URLSearchParams(window.location.search).get("lang")?.trim().toLowerCase();
    if (langParam === "en" || langParam === "en-us") {
      return "en-US";
    }
    if (langParam === "zh" || langParam === "zh-cn") {
      return "zh-CN";
    }
  } catch {
    // Ignore malformed query strings.
  }
  return null;
}

function detectBrowserLocale(): AppLocale {
  if (typeof window === "undefined") {
    return "en-US";
  }

  const languages = Array.isArray(window.navigator.languages)
    ? window.navigator.languages
    : [window.navigator.language];

  const matchedLocale = languages.find((language) =>
    language?.toLowerCase().startsWith("zh"),
  );

  return matchedLocale ? "zh-CN" : "en-US";
}

export function getPreferredLocale(): AppLocale {
  const urlLocale = detectUrlLocale();
  if (urlLocale) {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, urlLocale);
    } catch {
      // Ignore storage errors.
    }
    return urlLocale;
  }
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (saved === "en-US" || saved === "zh-CN") {
        return saved;
      }
    } catch {
      // Ignore storage access errors in restricted webviews.
    }
  }
  return detectBrowserLocale();
}

function syncDocumentLang(locale: AppLocale) {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.lang = locale === "en-US" ? "en" : "zh-CN";
}

export function setPreferredLocale(locale: AppLocale) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors.
  }
  try {
    const url = new URL(window.location.href);
    let changed = false;
    const EN_PREFIXABLE_PATHS = [
      "/",
      "/playground",
      "/pricing",
      "/frontend-prompts",
      "/topics",
      "/mcp/auth",
      "/auth/login",
      "/auth/register",
    ];
    if (locale === "zh-CN" && (url.pathname === "/en" || url.pathname.startsWith("/en/"))) {
      url.pathname = url.pathname === "/en" ? "/" : url.pathname.slice(3) || "/";
      changed = true;
    } else if (
      locale === "en-US" &&
      url.pathname !== "/en" &&
      !url.pathname.startsWith("/en/") &&
      (EN_PREFIXABLE_PATHS.includes(url.pathname) ||
        url.pathname.startsWith("/topics/") ||
        url.pathname.startsWith("/prompts/"))
    ) {
      url.pathname = url.pathname === "/" ? "/en" : `/en${url.pathname}`;
      changed = true;
    }
    const langParam = url.searchParams.get("lang")?.trim().toLowerCase();
    if ((locale === "zh-CN" && (langParam === "en" || langParam === "en-us")) ||
        (locale === "en-US" && (langParam === "zh" || langParam === "zh-cn"))) {
      url.searchParams.delete("lang");
      changed = true;
    }
    if (changed) {
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // Ignore history API errors.
  }
  syncDocumentLang(locale);
  window.dispatchEvent(new CustomEvent<AppLocale>(LOCALE_EVENT, { detail: locale }));
}

export function togglePreferredLocale() {
  const next: AppLocale = getPreferredLocale() === "zh-CN" ? "en-US" : "zh-CN";
  setPreferredLocale(next);
  return next;
}

export function usePreferredLocale() {
  const [locale, setLocale] = useState<AppLocale>(() => getPreferredLocale());

  useEffect(() => {
    syncDocumentLang(locale);
  }, [locale]);

  useEffect(() => {
    const syncLocale = () => {
      const next = getPreferredLocale();
      syncDocumentLang(next);
      setLocale(next);
    };

    window.addEventListener("languagechange", syncLocale);
    window.addEventListener(LOCALE_EVENT, syncLocale);
    window.addEventListener("storage", syncLocale);

    return () => {
      window.removeEventListener("languagechange", syncLocale);
      window.removeEventListener(LOCALE_EVENT, syncLocale);
      window.removeEventListener("storage", syncLocale);
    };
  }, []);

  return {
    locale,
    setLocale: setPreferredLocale,
    toggleLocale: togglePreferredLocale,
  };
}

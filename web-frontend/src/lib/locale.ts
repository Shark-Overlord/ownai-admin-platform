import { useEffect, useState } from "react";

export type AppLocale = "en-US" | "zh-CN";

const LOCALE_STORAGE_KEY = "ownai:preferred-locale";
const LOCALE_EVENT = "ownai:locale-changed";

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

export function setPreferredLocale(locale: AppLocale) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors.
  }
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
    const syncLocale = () => {
      setLocale(getPreferredLocale());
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

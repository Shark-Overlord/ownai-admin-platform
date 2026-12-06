import type { ArtworkDetailVO } from "@/lib/types";

const ACCESS_EVENT = "prompt-entitlement-changed";

export function notifyPromptAccess(detail: ArtworkDetailVO) {
  window.dispatchEvent(new CustomEvent(ACCESS_EVENT, { detail }));
}

export function subscribePromptAccess(listener: (detail: ArtworkDetailVO) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<ArtworkDetailVO>).detail);
  window.addEventListener(ACCESS_EVENT, handler);
  return () => window.removeEventListener(ACCESS_EVENT, handler);
}

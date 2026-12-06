import {
  getAuthSessionEventName,
  getPersistedAuthToken,
  getPersistedLoginUser,
} from "@/lib/auth-session";
import { getJson, postJson } from "@/lib/request";
import type { AnnouncementVO, Page } from "@/lib/types";

interface AnnouncementListRequest {
  current: number;
  pageSize: number;
  title?: string;
  type?: string;
}

const UNREAD_CACHE_TTL_MS = 60_000;

let cachedUnreadEntry: {
  userKey: string;
  value: number;
  expiresAt: number;
} | null = null;
let inflightUnreadRequest: Promise<number> | null = null;
let unreadSessionListenerRegistered = false;

export function invalidateUnreadAnnouncementCount() {
  cachedUnreadEntry = null;
}

function ensureUnreadSessionInvalidationListener() {
  if (unreadSessionListenerRegistered || typeof window === "undefined") {
    return;
  }
  unreadSessionListenerRegistered = true;
  window.addEventListener(getAuthSessionEventName(), () => {
    invalidateUnreadAnnouncementCount();
  });
}

export async function getUnreadAnnouncementCount(options?: { force?: boolean }) {
  ensureUnreadSessionInvalidationListener();
  const user = getPersistedLoginUser();
  const token = getPersistedAuthToken();
  if (!user && !token) {
    cachedUnreadEntry = null;
    return 0;
  }

  const userKey = String(user?.id ?? token ?? "");
  const now = Date.now();
  const hasFreshCache =
    cachedUnreadEntry !== null &&
    cachedUnreadEntry.userKey === userKey &&
    cachedUnreadEntry.expiresAt > now;

  if (
    !options?.force &&
    typeof document !== "undefined" &&
    document.visibilityState === "hidden"
  ) {
    return cachedUnreadEntry && cachedUnreadEntry.userKey === userKey
      ? cachedUnreadEntry.value
      : 0;
  }

  if (!options?.force && hasFreshCache && cachedUnreadEntry) {
    return cachedUnreadEntry.value;
  }

  if (inflightUnreadRequest) {
    return inflightUnreadRequest;
  }

  inflightUnreadRequest = getJson<number>("/announcement/unread/count", {
    includeAuthToken: true,
  })
    .then((result) => {
      const value = Math.max(0, result.data ?? 0);
      cachedUnreadEntry = {
        userKey,
        value,
        expiresAt: Date.now() + UNREAD_CACHE_TTL_MS,
      };
      return value;
    })
    .finally(() => {
      inflightUnreadRequest = null;
    });

  return inflightUnreadRequest;
}

export async function listAnnouncements(payload: AnnouncementListRequest) {
  const result = await postJson<Page<AnnouncementVO>>(
    "/announcement/list/page",
    payload,
    {
      includeAuthToken: true,
    },
  );

  return result.data;
}

export async function getAnnouncementDetail(id: number | string) {
  const result = await getJson<AnnouncementVO>("/announcement/get", {
    includeAuthToken: true,
    query: { id },
  });

  return result.data;
}

export async function markAnnouncementRead(id: number | string) {
  const result = await postJson<boolean>(
    "/announcement/read",
    { id },
    {
      includeAuthToken: true,
    },
  );
  invalidateUnreadAnnouncementCount();
  return result.data;
}

export async function markAllAnnouncementsRead() {
  const result = await postJson<boolean>(
    "/announcement/read/all",
    {},
    {
      includeAuthToken: true,
    },
  );
  invalidateUnreadAnnouncementCount();
  return result.data;
}

export async function getPopupAnnouncement(excludedIds: Array<number | string>) {
  const ids = excludedIds
    .map(String)
    .filter((id) => /^\d+$/.test(id) && id !== "0");
  const result = await postJson<AnnouncementVO | null>(
    "/news/popup/candidate",
    { ids },
    { includeAuthToken: true },
  );
  return result.data ?? null;
}

export async function dismissPopupAnnouncement(ids: Array<number | string>) {
  const safeIds = ids
    .map(String)
    .filter((id) => /^\d+$/.test(id) && id !== "0");
  if (!safeIds.length) return true;
  const result = await postJson<boolean>(
    "/news/popup/dismiss",
    { ids: safeIds },
    { includeAuthToken: true },
  );
  return result.data ?? true;
}

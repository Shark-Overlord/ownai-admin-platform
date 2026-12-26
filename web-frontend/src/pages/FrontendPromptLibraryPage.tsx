import ResourceHotSort from "@/components/ResourceHotSort";
import { trackResource, useResourceView } from "@/lib/resource-analytics";
import { usePromptUnlock } from "@/components/prompt/PromptUnlockProvider";
import { subscribePromptAccess } from "@/lib/prompt-unlock";
import { fetchVisualReferenceSpec } from "@/lib/design-spec";
import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  FileText,
  Heart,
  Home,
  LoaderCircle,
  Lock,
  LogIn,
  Layers3,
  Menu,
  PanelLeftOpen,
  PanelLeftClose,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { translateTaxonomyName } from "@/data/seoTopics";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";
import { AuthenticatedUserMenu } from "@/components/home/AuthenticatedUserMenu";
import { PromptMasonry } from "@/components/frontend-prompts/PromptMasonry";
import { DeconstructionFavoriteView } from "@/components/favorite/DeconstructionFavoriteView";
import { RequestErrorToast } from "@/components/ui/RequestErrorToast";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getAnnouncementDetail,
  getUnreadAnnouncementCount,
  listAnnouncements,
  markAnnouncementRead,
} from "@/lib/announcement";
import {
  getArtworkDetail,
  getArtworkHomeOverview,
  getArtworkPromptContent,
  getPromptAssetPromptContent,
  downloadArtworkSource,
  listHomeArtworks,
  normalizeArtworkToSiteItem,
} from "@/lib/artwork";
import {
  addArtworkFavorite,
  addPromptAssetFavorite,
  cancelArtworkFavorite,
  cancelPromptAssetFavorite,
  checkArtworkFavorite,
  checkPromptAssetFavorite,
  listMyArtworkFavorites,
  notifyArtworkFavoriteChange,
  notifyPromptAssetFavoriteChange,
  subscribeArtworkFavoriteChange,
  subscribePromptAssetFavoriteChange,
} from "@/lib/favorite";
import {
  clearPersistedLoginUser,
  getPersistedLoginUser,
  logoutUser,
  updatePersistedLoginUser,
} from "@/lib/auth";
import {
  getAuthSessionEventName,
  getPersistedAuthToken,
  isAuthStorageEvent,
} from "@/lib/auth-session";
import {
  getArtworkAccessState,
  isSupportedArtworkVideoUrl,
} from "@/lib/artwork-display-rules";
import { getJson, isAuthenticationError, RequestError } from "@/lib/request";
import { cn } from "@/lib/utils";
import type {
  CategoryVO,
  AnnouncementVO,
  LoginUserVO,
  SiteItem,
  TagVO,
} from "@/lib/types";

const IMAGE_PROMPT_CATEGORY_ID = "2057283059198771201";
const VIDEO_BACKGROUND_CATEGORY_ID = "2086654566127300610";
const PAGE_SIZE = 20;
const MAX_VISIBLE_AUTOPLAY_VIDEOS = 1; // 降低 COS 视频流量：视口内最多 1 路自动播放

interface ViewportAutoplayVideoEntry {
  priority: number;
  visible: boolean;
}

const viewportAutoplayVideos = new Map<HTMLVideoElement, ViewportAutoplayVideoEntry>();
let isViewportAutoplayVisibilityListenerAttached = false;
let viewportAutoplayShuffleTimer: number | undefined;

function syncViewportAutoplayVideos() {
  if (typeof document === "undefined") {
    return;
  }

  const canPlay = document.visibilityState === "visible";
  const selectedVideos = new Set(
    [...viewportAutoplayVideos.entries()]
      .filter(([video, entry]) => video.isConnected && entry.visible)
      .sort(([, left], [, right]) => left.priority - right.priority)
      .slice(0, MAX_VISIBLE_AUTOPLAY_VIDEOS)
      .map(([video]) => video),
  );

  viewportAutoplayVideos.forEach((_, video) => {
    if ((!canPlay || !selectedVideos.has(video)) && !video.paused) {
      video.pause();
    }
  });

  if (canPlay) {
    selectedVideos.forEach((video) => {
      if (video.paused) {
        void video.play().catch(() => undefined);
      }
    });
  }
}

function shuffleViewportAutoplayVideos() {
  if (document.visibilityState !== "visible") {
    return;
  }

  viewportAutoplayVideos.forEach((entry) => {
    entry.priority = Math.random();
  });
  syncViewportAutoplayVideos();
}

function registerViewportAutoplayVideo(video: HTMLVideoElement) {
  viewportAutoplayVideos.set(video, {
    priority: Math.random(),
    visible: false,
  });

  if (!isViewportAutoplayVisibilityListenerAttached) {
    document.addEventListener("visibilitychange", syncViewportAutoplayVideos);
    isViewportAutoplayVisibilityListenerAttached = true;
  }

  if (viewportAutoplayShuffleTimer === undefined) {
    viewportAutoplayShuffleTimer = window.setInterval(
      shuffleViewportAutoplayVideos,
      30_000, // 每 30s 随机换一次（原 10s，降低 COS 流量）
    );
  }

  const observer = new IntersectionObserver(
    ([entry]) => {
      const videoEntry = viewportAutoplayVideos.get(video);
      if (!videoEntry) {
        return;
      }

      videoEntry.visible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
      syncViewportAutoplayVideos();
    },
    { threshold: [0, 0.2] },
  );

  observer.observe(video);

  return () => {
    observer.disconnect();
    video.pause();
    viewportAutoplayVideos.delete(video);
    syncViewportAutoplayVideos();

    if (viewportAutoplayVideos.size === 0 && isViewportAutoplayVisibilityListenerAttached) {
      document.removeEventListener("visibilitychange", syncViewportAutoplayVideos);
      isViewportAutoplayVisibilityListenerAttached = false;
    }

    if (viewportAutoplayVideos.size === 0 && viewportAutoplayShuffleTimer !== undefined) {
      window.clearInterval(viewportAutoplayShuffleTimer);
      viewportAutoplayShuffleTimer = undefined;
    }
  };
}

function useViewportAutoplayVideo(videoUrl?: string) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) {
      return;
    }

    return registerViewportAutoplayVideo(video);
  }, [videoUrl]);

  return videoRef;
}

type FrontendPromptView = "home" | "library" | "favorites";
type CategoryKey = string;

export interface PromptDetailState {
  imageAspectRatio: number;
  isVertical: boolean;
  item: SiteItem;
  promptContent: string;
}

interface FrontendPromptFilter {
  categoryId?: string;
  tagId?: string;
}

interface FrontendPromptCategory {
  children?: FrontendPromptCategory[];
  description?: string;
  filter: FrontendPromptFilter;
  id: CategoryKey;
  name: string;
}

const CATEGORY_PROMPT_CARD_VARIANTS = [
  "square",
  "vertical",
  "square",
  "square",
  "square",
  "vertical",
  "square",
  "square",
  "vertical",
  "square",
  "square",
  "square",
] as const;

export function isVerticalCategoryPromptCard(index: number) {
  return CATEGORY_PROMPT_CARD_VARIANTS[index % CATEGORY_PROMPT_CARD_VARIANTS.length] === "vertical";
}

function getPromptImageAspectRatio(item: SiteItem) {
  if (
    typeof item.imageAspectRatio === "number" &&
    Number.isFinite(item.imageAspectRatio) &&
    item.imageAspectRatio > 0
  ) {
    return item.imageAspectRatio;
  }

  if (
    typeof item.imageWidth === "number" &&
    item.imageWidth > 0 &&
    typeof item.imageHeight === "number" &&
    item.imageHeight > 0
  ) {
    return item.imageWidth / item.imageHeight;
  }

  return undefined;
}

export function getPromptCardEstimatedHeight(item: SiteItem, index: number) {
  const fallbackRatio = isVerticalCategoryPromptCard(index) ? 9 / 16 : 4 / 3;
  const imageRatio = getPromptImageAspectRatio(item) ?? fallbackRatio;

  return 1 / imageRatio + 0.25;
}

type PersistedLoginUser = LoginUserVO & { userAccount?: string };

const MEMBER_LABELS: Record<string, string> = {
  NORMAL: "普通用户",
  MEMBER: "会员",
};

function getUserDisplayName(user: PersistedLoginUser) {
  return (
    user.userName?.trim() ||
    user.userAccount?.trim() ||
    "DESIGN EVERYTHING MEMBER"
  );
}

function getUserInitial(user: PersistedLoginUser) {
  return getUserDisplayName(user).charAt(0).toUpperCase() || "D";
}

function getUserMemberLabel(user: PersistedLoginUser, isEn = false) {
  const memberLevel = user.memberLevel?.trim().toUpperCase() || "NORMAL";
  if (isEn) {
    return memberLevel === "MEMBER" ? "Member" : "Free";
  }
  return MEMBER_LABELS[memberLevel] ?? `${user.memberLevel} 会员`;
}

function getAnnouncementText(value?: string) {
  return (value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAnnouncementUnread(announcement?: AnnouncementVO | null) {
  const readStatus = announcement?.readStatus;

  return readStatus === false || readStatus === 0 || readStatus === "0";
}

function getTrimmedText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function normalizeCategoryName(name: string) {
  return name.trim();
}

function dedupeCategories(categories: FrontendPromptCategory[]) {
  const seen = new Set<string>();

  return categories.filter((category) => {
    const key = String(category.id);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function normalizeTagChild(categoryId: string, tag: TagVO): FrontendPromptCategory | null {
  const name = getTrimmedText(tag.name);

  if (!name) {
    return null;
  }

  const tagId = String(tag.id ?? name);

  return {
    id: `tag:${categoryId}:${tagId}`,
    name,
    description: getTrimmedText(tag.description) || undefined,
    filter: {
      categoryId,
      tagId,
    },
  };
}

function normalizeCategoryNode(category: CategoryVO): FrontendPromptCategory | null {
  const name = getTrimmedText(category.name);

  if (!name) {
    return null;
  }

  const categoryId = String(category.id ?? name);
  const childCategories = (category.children ?? [])
    .map(normalizeCategoryNode)
    .filter((child): child is FrontendPromptCategory => Boolean(child));
  const tagChildren = (category.tags ?? [])
    .map((tag) => normalizeTagChild(categoryId, tag))
    .filter((child): child is FrontendPromptCategory => Boolean(child));

  return {
    id: `category:${categoryId}`,
    name,
    description: getTrimmedText(category.description) || undefined,
    filter: {
      categoryId,
    },
    children: dedupeCategories([...childCategories, ...tagChildren]),
  };
}

async function listFrontendCategoryNavigation(options?: { signal?: AbortSignal }) {
  const result = await getJson<CategoryVO[]>("/category/tree", {
    includeAuthToken: false,
    signal: options?.signal,
  });

  if (result.code !== 0) {
    throw new RequestError(result.message || "分类加载失败", {
      code: result.code,
    });
  }

  const remoteCategories = (result.data ?? [])
    .map(normalizeCategoryNode)
    .filter((category): category is FrontendPromptCategory => Boolean(category))
    .filter(
      (category) =>
        category.filter.categoryId !== IMAGE_PROMPT_CATEGORY_ID &&
        category.filter.categoryId !== VIDEO_BACKGROUND_CATEGORY_ID &&
        normalizeCategoryName(category.name) !== "视频背景素材" &&
        normalizeCategoryName(category.name) !== "样式/主题",
    );

  return dedupeCategories(remoteCategories);
}

function findCategoryById(
  categories: FrontendPromptCategory[],
  categoryId: CategoryKey,
): FrontendPromptCategory | null {
  for (const category of categories) {
    if (category.id === categoryId) {
      return category;
    }

    const childMatch = findCategoryById(category.children ?? [], categoryId);

    if (childMatch) {
      return childMatch;
    }
  }

  return null;
}

function getRelativeDateLabel(value?: string) {
  if (!value) {
    return "最近更新";
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "最近更新";
  }

  return parsed.toLocaleDateString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
  });
}

function getCategoryNameSet(categories: FrontendPromptCategory[]) {
  const names = new Set<string>();

  const collect = (categoryList: FrontendPromptCategory[]) => {
    categoryList.forEach((category) => {
      names.add(normalizeCategoryName(category.name));

      if (category.children?.length) {
        collect(category.children);
      }
    });
  };

  collect(categories);

  return names;
}

function filterFrontendItems(
  items: SiteItem[],
  categories: FrontendPromptCategory[],
) {
  const categoryNames = getCategoryNameSet(categories);

  return items.filter((item) => {
    const categoryName = normalizeCategoryName(item.category);

    return (
      categoryNames.has(categoryName) ||
      categoryName === "Untitled prompt asset"
    );
  });
}

function FrontendPromptSidebar({
  activeView,
  activeCategory,
  announcementUnreadCount,
  categories,
  isCollapsed,
  onCategoryChange,
  onAnnouncementUnreadCountChange,
  onToggleCollapsed,
  onViewChange,
  variant = "desktop",
}: {
  activeView: FrontendPromptView;
  activeCategory: CategoryKey;
  announcementUnreadCount: number;
  categories: FrontendPromptCategory[];
  isCollapsed: boolean;
  onCategoryChange: (categoryId: CategoryKey) => void;
  onAnnouncementUnreadCountChange: (count: number) => void;
  onToggleCollapsed: () => void;
  onViewChange: (view: FrontendPromptView) => void;
  variant?: "desktop" | "mobile";
}) {
  const navigate = useNavigate();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const [loginUser, setLoginUser] = useState<PersistedLoginUser | null>(
    () => getPersistedLoginUser() as PersistedLoginUser | null,
  );
  const [collapsedCategoryIds, setCollapsedCategoryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const items = [
    { id: "home" as const, icon: Home, label: isEn ? "Home" : "首页" },
    { id: "library" as const, icon: Layers3, label: isEn ? "All Assets" : "全部资源" },
    { id: "favorites" as const, icon: Heart, label: isEn ? "Saved" : "收藏" },
  ];

  useEffect(() => {
    const authSessionEvent = getAuthSessionEventName();
    const syncLoginUser = () => {
      setLoginUser(getPersistedLoginUser() as PersistedLoginUser | null);
    };
    const handleStorage = (event: StorageEvent) => {
      if (isAuthStorageEvent(event)) {
        syncLoginUser();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(authSessionEvent, syncLoginUser);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(authSessionEvent, syncLoginUser);
    };
  }, []);

  useEffect(() => {
    let isActive = true;
    const loginUserId = loginUser?.id;

    if (!loginUserId) {
      onAnnouncementUnreadCountChange(0);
      return () => {
        isActive = false;
      };
    }

    const fetchUnreadCount = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void getUnreadAnnouncementCount()
        .then((count) => {
          if (isActive) {
            onAnnouncementUnreadCountChange(Math.max(0, count));
          }
        })
        .catch(() => {
          if (isActive) {
            onAnnouncementUnreadCountChange(0);
          }
        });
    };

    fetchUnreadCount();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchUnreadCount();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isActive = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loginUser?.id, onAnnouncementUnreadCountChange]);

  useEffect(() => {
    const nextCollapsedIds = new Set<string>();

    categories.forEach((category) => {
      if (category.children?.length) {
        nextCollapsedIds.add(String(category.id));
      }
    });

    setCollapsedCategoryIds(nextCollapsedIds);
  }, [categories]);

  const handlePointBalanceChange = (pointBalance: number) => {
    updatePersistedLoginUser({ pointBalance });
  };

  const handleProfileOpen = () => {
    navigate("/profile");
  };

  const handleUpgrade = () => {
    navigate("/pricing");
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } finally {
      clearPersistedLoginUser();
      navigate("/auth/login", { replace: true });
    }
  };

  if (isCollapsed) {
    const iconButtonClassName =
      "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[var(--chat-sidebar-muted)] transition-colors hover:bg-[var(--chat-sidebar-hover)] hover:text-[var(--chat-sidebar-text)]";

    return (
      <aside className="image-studio-chat-sidebar hidden w-[64px] shrink-0 flex-col items-center border-r border-[var(--chat-sidebar-border)] bg-[var(--chat-sidebar-bg)] px-2 py-3 text-[var(--chat-sidebar-text)] lg:flex">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/")}
            className={cn(iconButtonClassName, "text-[var(--chat-sidebar-text)]")}
            aria-label="OwnAI"
            title="OwnAI"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center overflow-hidden rounded-[8px]">
              <img
                src="/images/ownai-logo.png"
                alt="OwnAI"
                className="h-7 w-7 object-contain"
                draggable={false}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapsed}
            className={iconButtonClassName}
            aria-label={isEn ? "Expand sidebar" : "展开导航栏"}
            title={isEn ? "Expand sidebar" : "展开导航栏"}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>

          {items.map((item) => {
            const Icon = item.icon;
            const active = item.id === "library"
              ? activeView === "library" && !activeCategory
              : activeView === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "library") {
                    onCategoryChange("");
                  } else {
                    onViewChange(item.id);
                  }
                }}
                className={cn(
                  iconButtonClassName,
                  active && "bg-[var(--chat-sidebar-active)] text-[var(--chat-sidebar-text)]",
                )}
                aria-label={item.label}
                title={item.label}
                aria-pressed={active}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>

        <div className="mt-auto flex h-9 w-9 items-center justify-center rounded-[8px]">
          {loginUser ? (
            <AuthenticatedUserMenu
              align="left"
              hasUnreadAnnouncements={announcementUnreadCount > 0}
              menuPlacement="top"
              onOpenProfile={handleProfileOpen}
              onPointBalanceChange={handlePointBalanceChange}
              onSignOut={handleSignOut}
              onUnreadAnnouncementCountChange={onAnnouncementUnreadCountChange}
              onUpgrade={handleUpgrade}
              triggerVariant="avatar"
              user={loginUser}
            />
          ) : (
            <button
              type="button"
              onClick={() => navigate("/auth/login", { state: { redirectTo: "/frontend-prompts" } })}
              aria-label={isEn ? "Sign in" : "登录"}
              title={isEn ? "Sign in" : "登录"}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] text-[var(--chat-sidebar-text)] transition-colors hover:bg-[var(--chat-sidebar-hover)]"
            >
              <LogIn className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        "image-studio-chat-sidebar shrink-0 flex-col bg-[var(--chat-sidebar-bg)] px-3 py-3 text-[var(--chat-sidebar-text)] transition-[width,padding] duration-200 ease-out",
        variant === "mobile"
          ? "flex h-full w-full"
          : "hidden border-r border-[var(--chat-sidebar-border)] lg:flex",
        variant === "desktop" && (isCollapsed ? "w-[76px]" : "w-[272px]"),
      )}
    >
      <div className="h-full overflow-visible pr-1">
        <div className="flex h-full min-h-0 flex-col overflow-hidden text-[13px] lg:overflow-visible">
      <div
        className={cn(
          "flex h-9 gap-2",
          isCollapsed
            ? "flex-col items-center justify-center"
            : "items-center justify-between",
        )}
      >
        <button
          type="button"
          onClick={() => navigate("/")}
          className={cn(
            "inline-flex min-w-0 shrink cursor-pointer items-center gap-2 rounded-[8px] text-left text-[var(--hero-ink)] transition-opacity hover:opacity-90",
            isCollapsed && "h-8 w-8 justify-center overflow-hidden rounded-[10px] px-0",
          )}
          aria-label="OwnAI"
        >
          <span className="inline-flex h-8 w-9 shrink-0 items-center justify-center">
            <img
              src="/images/ownai-logo.png"
              alt="OwnAI"
              className="h-7 w-auto object-contain drop-shadow-[0_8px_18px_rgba(91,125,210,0.16)]"
              draggable={false}
              decoding="async"
            />
          </span>
          {!isCollapsed ? (
            <span className="brand-script-logo truncate py-[2px] !text-[16px] !leading-[1.18]">
              OwnAI
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--chat-sidebar-muted)] transition-colors hover:bg-[var(--chat-sidebar-hover)] hover:text-[var(--chat-sidebar-text)]"
          aria-label={variant === "mobile" ? (isEn ? "Close menu" : "关闭导航") : isCollapsed ? (isEn ? "Expand sidebar" : "展开导航栏") : (isEn ? "Collapse sidebar" : "收起导航栏")}
          title={variant === "mobile" ? (isEn ? "Close menu" : "关闭导航") : isCollapsed ? (isEn ? "Expand sidebar" : "展开导航栏") : (isEn ? "Collapse sidebar" : "收起导航栏")}
        >
          {variant === "mobile" ? <X className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </div>

      <nav className={cn("mt-4 flex shrink-0 flex-col gap-1", isCollapsed && "items-center")}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === "library"
            ? activeView === "library" && !activeCategory
            : activeView === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "library") {
                  onCategoryChange("");
                } else {
                  onViewChange(item.id);
                }
              }}
              className={cn(
                "flex h-9 w-full cursor-pointer items-center rounded-[10px] text-left text-[14px] font-medium transition-colors",
                isCollapsed ? "justify-center px-0" : "gap-3 px-2.5",
                active
                  ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-sidebar-text)]"
                  : "text-[var(--chat-sidebar-text)] hover:bg-[var(--chat-sidebar-hover)]",
              )}
              aria-label={item.label}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className="h-4 w-4" />
              {!isCollapsed ? <span>{item.label}</span> : null}
            </button>
          );
        })}
      </nav>

      {!isCollapsed ? (
      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-2 pr-1 max-lg:pr-0">
        <div className="flex h-7 items-center px-2.5">
          <span className="text-[12px] font-semibold text-[var(--chat-sidebar-muted)]">
            {isEn ? "Categories" : "分类"}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto space-y-0.5 pr-0.5">
          {categories.map((category) => {
            const active = activeView === "library" && activeCategory === category.id;
            const children = category.children ?? [];
            const hasChildren = children.length > 0;
            const childrenCollapsed = collapsedCategoryIds.has(String(category.id));

            return (
              <div key={category.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (hasChildren) {
                      setCollapsedCategoryIds((currentIds) => {
                        const nextIds = new Set(currentIds);
                        const key = String(category.id);

                        if (nextIds.has(key)) {
                          nextIds.delete(key);
                        } else {
                          nextIds.add(key);
                        }

                        return nextIds;
                      });
                    }

                    onCategoryChange(category.id);
                  }}
                  className={cn(
                    "inline-flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors",
                    active
                      ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-sidebar-text)]"
                      : "text-[var(--chat-sidebar-muted)] hover:bg-[var(--chat-sidebar-hover)] hover:text-[var(--chat-sidebar-text)]",
                  )}
                  title={isEn ? translateTaxonomyName(category.name, locale) : (category.description || category.name)}
                >
                  <span className="truncate">{translateTaxonomyName(category.name, locale)}</span>
                  {hasChildren ? (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--chat-sidebar-muted)]">
                      {childrenCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </span>
                  ) : null}
                </button>

                {hasChildren && !childrenCollapsed ? (
                  <div className="ml-3 mt-1 border-l border-[var(--chat-sidebar-border)] pl-2">
                    {children.map((child) => {
                      const childActive = activeView === "library" && activeCategory === child.id;

                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => onCategoryChange(child.id)}
                          className={cn(
                            "mb-1 inline-flex min-h-8 w-full cursor-pointer items-center rounded-[8px] px-2.5 py-1.5 text-left text-[12px] transition-colors",
                            childActive
                              ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-sidebar-text)]"
                              : "text-[var(--chat-sidebar-muted)] hover:bg-[var(--chat-sidebar-hover)] hover:text-[var(--chat-sidebar-text)]",
                          )}
                          title={isEn ? translateTaxonomyName(child.name, locale) : (child.description || child.name)}
                        >
                          <span className="truncate">{translateTaxonomyName(child.name, locale)}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
          <Link
            to="/topics"
            className="mt-2 inline-flex min-h-8 w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium text-[var(--chat-sidebar-muted)] transition-colors hover:bg-[var(--chat-sidebar-hover)] hover:text-[var(--chat-sidebar-text)]"
          >
            <span className="truncate">{isEn ? "All Prompt Topics (26)" : "专题词库导览 (26)"}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
      ) : (
        <div className="min-h-0 flex-1" />
      )}

      {loginUser ? (
        <div className="mt-2.5 shrink-0 border-t border-[var(--chat-sidebar-border)] pt-2">
          <div className="flex items-center gap-2 px-1">
            <AuthenticatedUserMenu
              align="left"
              hasUnreadAnnouncements={announcementUnreadCount > 0}
              menuPlacement="top"
              onOpenProfile={handleProfileOpen}
              onPointBalanceChange={handlePointBalanceChange}
              onSignOut={handleSignOut}
              onUnreadAnnouncementCountChange={onAnnouncementUnreadCountChange}
              onUpgrade={handleUpgrade}
              triggerVariant="avatar"
              user={loginUser}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-medium leading-4 text-[var(--chat-sidebar-text)]">
                {getUserDisplayName(loginUser)}
              </p>
            </div>
            <p className="shrink-0 text-right text-[12px] font-semibold leading-4 text-[var(--chat-sidebar-text)]">
              {getUserMemberLabel(loginUser, isEn)}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 shrink-0 border-t border-[var(--chat-sidebar-border)] pt-2">
          <button
            type="button"
            onClick={() => navigate("/auth/login", { state: { redirectTo: "/frontend-prompts" } })}
            className="flex h-9 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 text-left text-[14px] font-medium text-[var(--chat-sidebar-text)] transition-colors hover:bg-[var(--chat-sidebar-hover)]"
          >
            <LogIn className="h-4 w-4" />
            <span>{isEn ? "Sign in / Sign up" : "登录 / 注册"}</span>
          </button>
        </div>
      )}
        </div>
      </div>
    </aside>
  );
}

function CardActionTooltip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 translate-y-1 whitespace-nowrap rounded-[6px] border border-[var(--frontend-prompt-card-border)] bg-[var(--chat-panel-bg)] px-2 py-1 text-[11px] font-medium leading-4 text-[var(--chat-ink)] opacity-0 shadow-[0_8px_20px_rgba(0,0,0,0.18)] transition-[opacity,transform] duration-150 group-hover/card-action:translate-y-0 group-hover/card-action:opacity-100 group-focus-visible/card-action:translate-y-0 group-focus-visible/card-action:opacity-100"
    >
      {label}
    </span>
  );
}

function ArtworkSourceButton({
  item,
  onMessage,
  variant,
}: {
  item: SiteItem;
  onMessage: (message: string) => void;
  variant: "card" | "section";
}) {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const navigate = useNavigate();
  const requestUnlock = usePromptUnlock();
  const [isDownloading, setIsDownloading] = useState(false);
  const hasSourceCode =
    item.sourceType === "artwork" && item.hasSourceCode === true;
  const isSourceLocked =
    hasSourceCode && getArtworkAccessState(item) === "locked";

  if (!hasSourceCode) {
    return null;
  }

  const redirectToLogin = () => {
    navigate("/auth/login", {
      state: {
        redirectTo: "/frontend-prompts",
      },
    });
  };

  const handleDownload = async () => {
    if (isDownloading) {
      return;
    }

    if (isSourceLocked) {
      await requestUnlock(item.id);
      return; // A second, explicit click downloads the unlocked package.
    }

    if (!getPersistedLoginUser() || !getPersistedAuthToken()) {
      redirectToLogin();
      return;
    }

    setIsDownloading(true);

    try {
      await downloadArtworkSource(item.id, item.title);
    } catch (error) {
      if (
        error instanceof RequestError &&
        (error.status === 404 || error.code === 40400)
      ) {
        onMessage(isEn ? "Source bundle unavailable for this item" : "该作品暂未提供源码");
        return;
      }

      if (
        error instanceof RequestError &&
        (error.status === 403 || error.code === 40300 || error.code === 40101)
      ) {
        await requestUnlock(item.id);
        return;
      }

      if (isAuthenticationError(error)) {
        redirectToLogin();
        return;
      }

      onMessage(
        error instanceof RequestError ? error.message : (isEn ? "Source download failed" : "源码下载失败"),
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const label = isDownloading
    ? (isEn ? "Downloading" : "下载中")
    : isSourceLocked
      ? (isEn ? "Unlock Source" : "解锁源码")
      : (isEn ? "Download Source" : "下载源码");
  const Icon = isDownloading
    ? LoaderCircle
    : isSourceLocked
      ? Lock
      : Download;

  if (variant === "section") {
    return (
      <button
        type="button"
        onClick={() => void handleDownload()}
        disabled={isDownloading}
        className="mt-2 flex h-10 w-full cursor-pointer items-center justify-between rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-4 text-left text-[14px] font-semibold text-[var(--chat-ink)] shadow-[0_2px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[var(--chat-border-strong)] hover:bg-[var(--chat-control-hover)] disabled:cursor-not-allowed disabled:opacity-70 dark:shadow-[0_10px_30px_rgba(0,0,0,0.22)]"
      >
        <span className="inline-flex items-center gap-2">
          <Code2 className="h-4 w-4 text-[var(--chat-muted)]" />
          {isEn ? "Source" : "源码"}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--chat-muted)]">
          <Icon
            className={cn("h-3.5 w-3.5", isDownloading && "animate-spin")}
          />
          {label}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        void handleDownload();
      }}
      disabled={isDownloading}
      className="group/card-action relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-card-control-bg)] text-[var(--frontend-prompt-card-control-text)] transition-colors hover:border-[var(--frontend-prompt-card-border-hover)] hover:bg-[var(--frontend-prompt-card-control-hover)] hover:text-[var(--frontend-prompt-card-text)] disabled:cursor-not-allowed disabled:opacity-70"
      aria-label={label}
    >
      <Icon className={cn("h-3.5 w-3.5", isDownloading && "animate-spin")} />
      <CardActionTooltip label={label} />
    </button>
  );
}

function ArtworkDeconstructionButton({
  item,
  variant,
}: {
  item: SiteItem;
  variant: "card" | "section";
}) {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const requestUnlock = usePromptUnlock();
  const isAvailable =
    item.sourceType === "artwork" && item.isDeconstructed === true;
  const isLocked = isAvailable && getArtworkAccessState(item) === "locked";

  if (!isAvailable) {
    return null;
  }

  const openDeconstruction = async () => {
    if (isLocked) {
      await requestUnlock(item.id);
      return;
    }

    window.open(
      `/artwork/deconstruction/${encodeURIComponent(item.id)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  if (variant === "section") {
    return (
      <button
        type="button"
        onClick={() => void openDeconstruction()}
        className="mt-3 flex h-10 w-full cursor-pointer items-center justify-between rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-4 text-left text-[14px] font-semibold text-[var(--chat-ink)] shadow-[0_2px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[var(--chat-border-strong)] hover:bg-[var(--chat-control-hover)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.22)]"
      >
        <span className="inline-flex items-center gap-2">
          <Layers3 className="h-4 w-4 text-[var(--chat-muted)]" />
          {isEn ? "Deconstruction" : "作品解构"}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--chat-muted)]">
          {isLocked ? <Lock className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          {isLocked ? (isEn ? "Unlock to View" : "解锁查看") : (isEn ? "View Breakdown" : "查看解构")}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        void openDeconstruction();
      }}
      className="group/card-action relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-card-control-bg)] text-[var(--frontend-prompt-card-control-text)] transition-colors hover:border-[var(--frontend-prompt-card-border-hover)] hover:bg-[var(--frontend-prompt-card-control-hover)] hover:text-[var(--frontend-prompt-card-text)]"
      aria-label={isLocked ? (isEn ? "Unlock breakdown" : "解锁后查看作品解构") : (isEn ? "View breakdown" : "查看作品解构")}
    >
      {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Layers3 className="h-3.5 w-3.5" />}
      <CardActionTooltip label={isLocked ? (isEn ? "Unlock breakdown" : "解锁后查看作品解构") : (isEn ? "View breakdown" : "查看作品解构")} />
    </button>
  );
}

export function PromptCard({
  item,
  index,
  onCopy,
  onMessage,
  onOpen,
}: {
  item: SiteItem;
  index: number;
  onCopy: (item: SiteItem) => Promise<boolean>;
  onMessage: (message: string) => void;
  onOpen: (item: SiteItem, imageAspectRatio: number) => Promise<boolean>;
}) {
  const navigate = useNavigate();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const requestUnlock = usePromptUnlock();
  const displayTitle = isEn ? item.titleEn || item.title : item.title;
  const displayCategory = isEn
    ? item.categoryEn || translateTaxonomyName(item.category, "en-US")
    : item.category;
  const fallbackAspectRatio = isVerticalCategoryPromptCard(index) ? 9 / 16 : 4 / 3;
  const imageAspectRatio = getPromptImageAspectRatio(item) ?? fallbackAspectRatio;
  const isArtworkFavorite = item.sourceType === "artwork";
  const hasFavoriteApi = isArtworkFavorite || item.sourceType === "promptAsset";
  const [isFavorited, setIsFavorited] = useState(Boolean(item.favorited));
  const [favoriteCount, setFavoriteCount] = useState(item.favoriteCount ?? 0);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isOpenLoading, setIsOpenLoading] = useState(false);
  const [isCopyLoading, setIsCopyLoading] = useState(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
  const [isCoverUnavailable, setIsCoverUnavailable] = useState(!item.image);
  const [isVideoUnavailable, setIsVideoUnavailable] = useState(false);
  const videoUrl = item.videoUrl && isSupportedArtworkVideoUrl(item.videoUrl)
    ? item.videoUrl
    : undefined;
  const videoRef = useViewportAutoplayVideo(isVideoUnavailable ? undefined : videoUrl);
  const isImageLoaded = loadedImageUrl === item.image;
  const isMediaReady = isImageLoaded || isCoverUnavailable;
  const accessState = getArtworkAccessState(item);
  const isLocked = accessState === "locked";
  const isLoggedIn = Boolean(getPersistedLoginUser());

  useEffect(() => {
    setLoadedImageUrl(null);
    setIsCoverUnavailable(!item.image);
  }, [item.id, item.image]);

  useEffect(() => {
    setIsVideoUnavailable(false);
  }, [item.id, videoUrl]);

  useEffect(() => {
    setIsFavorited(Boolean(item.favorited));
    setFavoriteCount(item.favoriteCount ?? 0);
  }, [item.favoriteCount, item.favorited, item.id]);

  useEffect(() => {
    if (!hasFavoriteApi || !getPersistedLoginUser()) {
      setIsFavorited(false);
      return;
    }

    if (isArtworkFavorite && item.favorited !== undefined) {
      return;
    }

    const controller = new AbortController();
    let isActive = true;
    const favoriteCheck = isArtworkFavorite
      ? checkArtworkFavorite(item.id, { signal: controller.signal })
      : checkPromptAssetFavorite(item.id, { signal: controller.signal });

    void favoriteCheck
      .then((nextValue) => {
        if (isActive) {
          setIsFavorited(nextValue);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [hasFavoriteApi, isArtworkFavorite, item.favorited, item.id]);

  useEffect(() => {
    if (!hasFavoriteApi) {
      return;
    }

    if (isArtworkFavorite) {
      return subscribeArtworkFavoriteChange((change) => {
        if (String(change.artworkId) === String(item.id)) {
          setIsFavorited(change.isFavorited);
          if (change.favoriteCount !== undefined) {
            setFavoriteCount(change.favoriteCount);
          }
        }
      });
    }

    return subscribePromptAssetFavoriteChange((change) => {
      if (String(change.promptAssetId) === String(item.id)) {
        setIsFavorited(change.isFavorited);
      }
    });
  }, [hasFavoriteApi, isArtworkFavorite, item.id]);

  const redirectToLogin = () => {
    navigate("/auth/login", {
      state: {
        redirectTo: "/frontend-prompts",
      },
    });
  };

  const handleUnlock = () => {
    if (item.sourceType === "artwork") { void requestUnlock(item.id); return; }
    if (isLoggedIn) {
      navigate("/pricing");
    } else {
      redirectToLogin();
    }
  };

  const handleFavorite = async () => {
    if (!hasFavoriteApi || isFavoriteLoading) {
      return;
    }

    if (!getPersistedLoginUser()) {
      redirectToLogin();
      return;
    }

    const previousValue = isFavorited;
    const previousCount = favoriteCount;
    const nextValue = !previousValue;
    const nextCount = nextValue
      ? previousCount + 1
      : Math.max(previousCount - 1, 0);

    setIsFavorited(nextValue);
    setFavoriteCount(nextCount);
    setIsFavoriteLoading(true);

    if (isArtworkFavorite) {
      notifyArtworkFavoriteChange({
        artworkId: String(item.id),
        favoriteCount: nextCount,
        isFavorited: nextValue,
      });
    } else {
      notifyPromptAssetFavoriteChange({
        promptAssetId: String(item.id),
        isFavorited: nextValue,
      });
    }

    try {
      if (nextValue) {
        if (isArtworkFavorite) {
          await addArtworkFavorite(item.id);
        } else {
          await addPromptAssetFavorite(item.id);
        }
      } else if (isArtworkFavorite) {
        await cancelArtworkFavorite(item.id);
      } else {
        await cancelPromptAssetFavorite(item.id);
      }
    } catch (error) {
      if (isAuthenticationError(error)) {
        redirectToLogin();
        return;
      }

      setIsFavorited(previousValue);
      setFavoriteCount(previousCount);
      if (isArtworkFavorite) {
        notifyArtworkFavoriteChange({
          artworkId: String(item.id),
          favoriteCount: previousCount,
          isFavorited: previousValue,
        });
      } else {
        notifyPromptAssetFavoriteChange({
          promptAssetId: String(item.id),
          isFavorited: previousValue,
        });
      }
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  const handleOpen = async () => {
    if (isOpenLoading) {
      return;
    }

    setIsOpenLoading(true);

    try {
      await onOpen(item, imageAspectRatio);
    } finally {
      setIsOpenLoading(false);
    }
  };

  const handleCopy = async () => {
    if (isLocked) {
      handleUnlock();
      return;
    }

    if (isCopyLoading) {
      return;
    }

    setIsCopyLoading(true);

    try {
      const didComplete = await onCopy(item);

      if (didComplete) {
        setIsCopied(true);
        window.setTimeout(() => setIsCopied(false), 1400);
      }
    } finally {
      setIsCopyLoading(false);
    }
  };

  return (
    <article
      aria-busy={isOpenLoading || isCopyLoading}
      className="group relative inline-flex w-full flex-col overflow-hidden rounded-[16px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-card-bg)] shadow-[var(--frontend-prompt-card-shadow)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--frontend-prompt-card-border-hover)] hover:shadow-[var(--frontend-prompt-card-shadow-hover)]"
    >
      <button
        type="button"
        onClick={() => void handleOpen()}
        disabled={isOpenLoading}
        aria-label={isEn ? `View ${displayTitle}` : `查看 ${displayTitle}`}
        className="absolute inset-0 z-10 cursor-pointer rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--chat-border-strong)]"
      />
      <div className="relative shrink-0 overflow-hidden bg-[var(--frontend-prompt-card-image-bg)]" style={{ aspectRatio: imageAspectRatio }}>
        {!isMediaReady ? (
          <div className="frontend-prompt-card-skeleton absolute inset-0 opacity-95" />
        ) : null}
        {!isCoverUnavailable && item.image ? (
          <img
            key={item.image}
            src={item.image}
            alt={isEn ? `${displayTitle} preview` : `${displayTitle} 预览`}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            onLoad={() => setLoadedImageUrl(item.image)}
            onError={() => setIsCoverUnavailable(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--frontend-prompt-card-muted)]">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
        {videoUrl && !isVideoUnavailable ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={item.image || undefined}
            muted
            loop
            playsInline
            preload="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full bg-[var(--frontend-prompt-card-image-bg)] object-cover"
            onError={() => setIsVideoUnavailable(true)}
          />
        ) : null}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();

            if (hasFavoriteApi) {
              void handleFavorite();
            }
          }}
          disabled={hasFavoriteApi && isFavoriteLoading}
          className={cn(
            "absolute right-2.5 top-2.5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-favorite-bg)] text-[var(--frontend-prompt-card-muted)] opacity-0 shadow-[0_12px_28px_rgba(0,0,0,0.14)] backdrop-blur-md transition-[background-color,border-color,color,opacity] group-hover:opacity-100 focus-visible:opacity-100 hover:border-[var(--frontend-prompt-card-border-hover)] hover:bg-[var(--frontend-prompt-favorite-hover-bg)] hover:text-[var(--frontend-prompt-card-text)] disabled:cursor-not-allowed disabled:opacity-70",
            isFavorited && "text-amber-500 opacity-100",
          )}
          aria-label={isFavorited ? (isEn ? "Remove from saved" : "取消收藏") : (isEn ? "Save" : "收藏")}
          aria-pressed={hasFavoriteApi ? isFavorited : undefined}
          title={
            hasFavoriteApi
              ? `${isFavorited ? (isEn ? "Remove from saved" : "取消收藏") : (isEn ? "Save" : "收藏")} (${favoriteCount})`
              : (isEn ? "Save" : "收藏")
          }
        >
          {isFavoriteLoading ? (
            <LoaderCircle className="h-4 w-4 animate-spin" />
          ) : (
            <Star className="h-4 w-4" fill={isFavorited ? "currentColor" : "none"} />
          )}
        </button>
      </div>

      <div className="flex min-h-[64px] shrink-0 items-center justify-between gap-2 bg-[var(--frontend-prompt-card-footer-bg)] px-3 pb-3 pt-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] font-semibold leading-5 text-[var(--frontend-prompt-card-text)]">
            {displayTitle}
          </h3>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-[var(--frontend-prompt-card-muted)]">
            <span className="truncate">
              {item.permanentlyUnlocked
                ? (isEn ? "Unlocked" : "已解锁")
                : displayCategory || (isEn ? "Frontend UI" : "前端提示词")}
            </span>
            {isLocked ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  handleUnlock();
                }}
                className="relative z-20 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-[var(--frontend-prompt-card-muted)] transition-colors hover:bg-[var(--frontend-prompt-card-control-hover)] hover:text-[var(--frontend-prompt-card-text)]"
                aria-label={isEn ? "Unlock options" : "查看解锁方式"}
                title={isEn ? "Unlock options" : "查看解锁方式"}
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
        <div className="relative z-20 flex shrink-0 items-center gap-1.5">
          <ArtworkDeconstructionButton item={item} variant="card" />
          <ArtworkSourceButton
            item={item}
            onMessage={onMessage}
            variant="card"
          />
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              void handleCopy();
            }}
            disabled={isCopyLoading}
            className="group/card-action relative inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-card-control-bg)] text-[var(--frontend-prompt-card-control-text)] transition-colors hover:border-[var(--frontend-prompt-card-border-hover)] hover:bg-[var(--frontend-prompt-card-control-hover)] hover:text-[var(--frontend-prompt-card-text)] disabled:cursor-not-allowed disabled:opacity-70"
            aria-label={
              isCopyLoading
                ? (isEn ? "Loading prompt" : "正在读取提示词")
                : isLocked
                  ? (isEn ? "Unlock prompt" : "开通会员解锁")
                  : isCopied
                    ? (isEn ? "Prompt copied" : "提示词已复制")
                    : (isEn ? "Copy prompt" : "复制提示词")
            }
          >
            {isCopyLoading ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : isLocked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : isCopied ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <CardActionTooltip
              label={
                isCopyLoading
                  ? (isEn ? "Loading prompt" : "正在读取提示词")
                  : isLocked
                    ? isLoggedIn
                      ? (isEn ? "Unlock with Pass" : "开通会员解锁")
                      : (isEn ? "Sign in to unlock" : "登录后解锁提示词")
                    : isCopied
                      ? (isEn ? "Prompt copied" : "提示词已复制")
                      : (isEn ? "Copy prompt" : "复制提示词")
              }
            />
          </button>
        </div>
      </div>
    </article>
  );
}

export function PromptCardSkeleton({ index }: { index: number }) {
  const isVertical = isVerticalCategoryPromptCard(index);

  return (
    <div
      className={cn(
        "inline-flex w-full break-inside-avoid-column flex-col overflow-hidden rounded-[16px] border border-[var(--frontend-prompt-card-border)] bg-[var(--frontend-prompt-card-bg)]",
        isVertical ? "aspect-[1/2]" : "aspect-square",
      )}
      aria-hidden="true"
    >
      <div
        className={cn(
          "frontend-prompt-card-skeleton",
          isVertical ? "min-h-0 flex-1" : "aspect-[4/3] shrink-0",
        )}
      />
      <div
        className={cn(
          "flex items-center justify-between gap-3 bg-[var(--frontend-prompt-card-footer-bg)] px-3 pb-3 pt-2.5",
          isVertical ? "min-h-[64px] shrink-0" : "min-h-0 flex-1",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="h-3.5 w-3/4 animate-pulse rounded-[5px] bg-[var(--chat-control-soft)]" />
          <div className="mt-2 h-3 w-1/2 animate-pulse rounded-[5px] bg-[var(--chat-control-soft)]" />
        </div>
        <div className="h-8 w-14 shrink-0 animate-pulse rounded-[8px] bg-[var(--chat-control-soft)]" />
      </div>
    </div>
  );
}

function EmptyState({
  message,
  title,
  action,
}: {
  message: string;
  title?: string;
  action?: React.ReactNode;
}) {
  const { locale } = usePreferredLocale();
  const resolvedTitle = title ?? (locale === "en-US" ? "No references found" : "暂无前端提示词");
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-6 py-12 text-center">
      <div className="inline-flex h-12 w-12 items-center justify-center rounded-[16px] bg-[var(--chat-control-soft)] text-[var(--chat-muted)]">
        <FileText className="h-5 w-5" />
      </div>
      <h3 className="mt-4 text-[17px] font-semibold text-[var(--chat-ink)]">
        {resolvedTitle}
      </h3>
      <p className="mt-2 max-w-[420px] text-[13px] leading-6 text-[var(--chat-muted)]">
        {message}
      </p>
      {action}
    </div>
  );
}

export function PromptDetailDialog({
  detail,
  onClose,
  onMessage,
}: {
  detail: PromptDetailState;
  onClose: () => void;
  onMessage: (message: string) => void;
}) {
  const navigate = useNavigate();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const requestUnlock = usePromptUnlock();
  const dialogTitle = isEn ? detail.item.titleEn || detail.item.title : detail.item.title;
  const dialogCategory = isEn
    ? detail.item.categoryEn || translateTaxonomyName(detail.item.category, "en-US")
    : detail.item.category;
  const [isCopied, setIsCopied] = useState(false);
  const [isDesignMdLoading, setIsDesignMdLoading] = useState(false);
  const [isDesignMdCopied, setIsDesignMdCopied] = useState(false);
  const [isFavorited, setIsFavorited] = useState(Boolean(detail.item.favorited));
  const [favoriteCount, setFavoriteCount] = useState(detail.item.favoriteCount ?? 0);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);
  const [isVideoUnavailable, setIsVideoUnavailable] = useState(false);
  const accessState = getArtworkAccessState(detail.item);
  const isLocked = accessState === "locked";
  const isArtworkFavorite = detail.item.sourceType === "artwork";
  const hasFavoriteApi = isArtworkFavorite || detail.item.sourceType === "promptAsset";
  const hasArtworkSourceCode =
    detail.item.sourceType === "artwork" && detail.item.hasSourceCode === true;
  const shouldShowSections =
    detail.item.sourceType !== "artwork" || hasArtworkSourceCode;

  useEffect(() => {
    setIsFavorited(Boolean(detail.item.favorited));
    setFavoriteCount(detail.item.favoriteCount ?? 0);
  }, [detail.item.favoriteCount, detail.item.favorited, detail.item.id]);

  useEffect(() => {
    if (!hasFavoriteApi || !getPersistedLoginUser()) {
      setIsFavorited(false);
      return;
    }

    if (isArtworkFavorite && detail.item.favorited !== undefined) {
      return;
    }

    const controller = new AbortController();
    let isActive = true;
    const favoriteCheck = isArtworkFavorite
      ? checkArtworkFavorite(detail.item.id, { signal: controller.signal })
      : checkPromptAssetFavorite(detail.item.id, { signal: controller.signal });

    void favoriteCheck
      .then((nextValue) => {
        if (isActive) {
          setIsFavorited(nextValue);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [detail.item.favorited, detail.item.id, hasFavoriteApi, isArtworkFavorite]);

  useEffect(() => {
    if (!hasFavoriteApi) {
      return;
    }

    if (isArtworkFavorite) {
      return subscribeArtworkFavoriteChange((change) => {
        if (String(change.artworkId) === String(detail.item.id)) {
          setIsFavorited(change.isFavorited);
          if (change.favoriteCount !== undefined) {
            setFavoriteCount(change.favoriteCount);
          }
        }
      });
    }

    return subscribePromptAssetFavoriteChange((change) => {
      if (String(change.promptAssetId) === String(detail.item.id)) {
        setIsFavorited(change.isFavorited);
      }
    });
  }, [detail.item.id, hasFavoriteApi, isArtworkFavorite]);

  const redirectToLogin = () => {
    navigate("/auth/login", {
      state: {
        redirectTo: "/frontend-prompts",
      },
    });
  };

  const handleUnlock = () => {
    if (detail.item.sourceType === "artwork") { void requestUnlock(detail.item.id); return; }
    if (getPersistedLoginUser()) {
      navigate("/pricing");
    } else {
      redirectToLogin();
    }
  };

  const handleCopyDesignMd = async () => {
    if (detail.item.sourceType !== "artwork" || isDesignMdLoading) {
      return;
    }
    setIsDesignMdLoading(true);
    try {
      const spec = await fetchVisualReferenceSpec(detail.item.id, locale);
      await navigator.clipboard.writeText(spec.designMd);
      setIsDesignMdCopied(true);
      window.setTimeout(() => setIsDesignMdCopied(false), 1800);
      if (spec.usedTrial) {
        onMessage(
          isEn
            ? `Full DESIGN.md copied (${spec.trialRemaining ?? 0} free full exports left)`
            : `已复制完整 DESIGN.md（剩余 ${spec.trialRemaining ?? 0} 次免费完整体验）`,
        );
      } else if (!spec.isFullAccess) {
        onMessage(
          isEn
            ? "Preview DESIGN.md copied — sign in for 2 free full exports or upgrade"
            : "已复制精简版 DESIGN.md，登录可享 2 次免费完整规范导出",
        );
      } else {
        onMessage(isEn ? "DESIGN.md copied for AI coding tools" : "已复制 DESIGN.md 视觉参考规范");
      }
    } catch (error) {
      if (error instanceof RequestError && error.code === 42900) {
        onMessage(error.message);
      } else {
        onMessage(isEn ? "Failed to export DESIGN.md" : "DESIGN.md 生成失败，请重试");
      }
    } finally {
      setIsDesignMdLoading(false);
    }
  };

  const handleCopy = async () => {
    if (isLocked) {
      handleUnlock();
      return;
    }

    try {
      const content = detail.item.sourceType === "artwork"
        ? await getArtworkPromptContent(detail.item.id) : detail.promptContent;
      await navigator.clipboard.writeText(content);
      void trackResource(detail.item.sourceType === "artwork" ? "artwork" : "image_prompt", detail.item.id, "copy");
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1400);
    } catch (error) {
      if (detail.item.sourceType === "artwork" && error instanceof RequestError && [40101, 40300].includes(error.code ?? 0)) {
        await requestUnlock(detail.item.id);
      } else { onMessage("复制失败，请重试"); }
    }
  };

  const handleFavorite = async () => {
    if (!hasFavoriteApi) {
      return;
    }

    if (isFavoriteLoading) {
      return;
    }

    if (!getPersistedLoginUser()) {
      redirectToLogin();
      return;
    }

    const previousValue = isFavorited;
    const previousCount = favoriteCount;
    const nextValue = !previousValue;
    const nextCount = nextValue
      ? previousCount + 1
      : Math.max(previousCount - 1, 0);

    setIsFavorited(nextValue);
    setFavoriteCount(nextCount);
    setIsFavoriteLoading(true);

    if (isArtworkFavorite) {
      notifyArtworkFavoriteChange({
        artworkId: String(detail.item.id),
        favoriteCount: nextCount,
        isFavorited: nextValue,
      });
    } else {
      notifyPromptAssetFavoriteChange({
        promptAssetId: String(detail.item.id),
        isFavorited: nextValue,
      });
    }

    try {
      if (nextValue) {
        if (isArtworkFavorite) {
          await addArtworkFavorite(detail.item.id);
        } else {
          await addPromptAssetFavorite(detail.item.id);
        }
      } else if (isArtworkFavorite) {
        await cancelArtworkFavorite(detail.item.id);
      } else {
        await cancelPromptAssetFavorite(detail.item.id);
      }
    } catch (error) {
      if (isAuthenticationError(error)) {
        redirectToLogin();
        return;
      }

      setIsFavorited(previousValue);
      setFavoriteCount(previousCount);
      if (isArtworkFavorite) {
        notifyArtworkFavoriteChange({
          artworkId: String(detail.item.id),
          favoriteCount: previousCount,
          isFavorited: previousValue,
        });
      } else {
        notifyPromptAssetFavoriteChange({
          promptAssetId: String(detail.item.id),
          isFavorited: previousValue,
        });
      }
      onMessage(error instanceof RequestError ? error.message : "收藏操作失败");
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <div className="frontend-prompt-dialog-layer frontend-prompt-preview-light fixed inset-0 z-[70] flex items-center justify-center px-4 py-5 text-[var(--chat-ink)] sm:px-5 sm:py-6">
          <DialogPrimitive.Overlay className="absolute inset-0 bg-black/32 dark:bg-black/42" />
          <DialogPrimitive.Content
            className={cn(
              "relative z-[1] flex flex-col overflow-hidden rounded-[24px] border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] shadow-[0_1px_1px_rgba(0,0,0,0.02),0_8px_16px_-4px_rgba(0,0,0,0.04),0_24px_32px_-8px_rgba(0,0,0,0.16)] focus:outline-none lg:flex-row dark:shadow-[0_1px_0_rgba(255,255,255,0.05)_inset,0_32px_90px_rgba(0,0,0,0.46)]",
              detail.isVertical
                ? "w-auto max-w-[calc(100vw-40px)]"
                : "max-h-[min(760px,calc(100dvh-48px))] w-full max-w-[1180px]",
            )}
            style={
              detail.isVertical
                ? { height: "min(880px, calc(100dvh - 32px))" }
                : undefined
            }
          >
          <DialogPrimitive.Title className="sr-only">
            {dialogTitle}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {isEn ? `${dialogTitle} full UI prompt and preview` : `${dialogTitle} 的完整提示词与媒体预览`}
          </DialogPrimitive.Description>

          <aside className="flex shrink-0 flex-col border-b border-[var(--chat-border)] bg-[var(--chat-panel-soft)] px-5 py-5 sm:px-7 sm:py-7 lg:w-[320px] lg:border-b-0 lg:border-r">
            <p className="pr-10 text-[26px] font-semibold leading-8 text-[var(--chat-ink)] lg:pr-0">
              {dialogTitle}
            </p>
            <div className="mt-2 flex items-center gap-2 text-[15px] text-[var(--chat-muted)]">
              <span>{dialogCategory || (isEn ? "Frontend UI" : "前端提示词")}</span>
              {detail.item.permanentlyUnlocked && <span className="text-[12px]">{isEn ? "Unlocked" : "已解锁"}</span>}
              {isLocked ? (
                <button
                  type="button"
                  onClick={handleUnlock}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-[var(--chat-muted)] transition-colors hover:bg-[var(--chat-control-hover)] hover:text-[var(--chat-ink)]"
                  aria-label={isEn ? "Unlock options" : "查看解锁方式"}
                  title={isEn ? "Unlock options" : "查看解锁方式"}
                >
                  <Lock className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                if (hasFavoriteApi) {
                  void handleFavorite();
                }
              }}
              disabled={hasFavoriteApi && isFavoriteLoading}
              className={cn(
                "mt-7 inline-flex items-center gap-2 self-start text-[14px] text-[var(--chat-muted)] transition-colors hover:text-[var(--chat-ink)] disabled:cursor-not-allowed disabled:opacity-70",
                isFavorited && "text-amber-500",
              )}
              aria-label={isFavorited ? (isEn ? "Remove from saved" : "取消收藏") : (isEn ? "Save" : "收藏")}
              aria-pressed={hasFavoriteApi ? isFavorited : undefined}
              title={hasFavoriteApi ? (isFavorited ? (isEn ? "Remove from saved" : "取消收藏") : (isEn ? "Save" : "收藏")) : (isEn ? "Save" : "收藏")}
            >
              {isFavoriteLoading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Star
                  className="h-4 w-4"
                  fill={isFavorited ? "currentColor" : "none"}
                />
              )}
              <span>{isEn ? (isFavorited ? "Saved" : "Save") : (isFavorited ? "已收藏" : "收藏")} · {favoriteCount}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="mt-7 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--chat-primary-bg)] px-4 text-[14px] font-semibold text-[var(--chat-primary-text)] transition-colors hover:bg-[var(--chat-primary-hover)]"
            >
              {isLocked ? (
                <Lock className="h-4 w-4" />
              ) : isCopied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>
                {isLocked
                  ? getPersistedLoginUser()
                    ? (isEn ? "Unlock with Pass" : "开通会员解锁")
                    : (isEn ? "Sign in to Unlock" : "登录解锁")
                  : isCopied
                    ? (isEn ? "Copied" : "已复制")
                    : (isEn ? "Copy Full Prompt" : "复制完整提示词")}
              </span>
            </button>

            <ArtworkDeconstructionButton
              item={detail.item}
              variant="section"
            />

            {detail.item.sourceType === "artwork" ? (
              <button
                type="button"
                disabled={isDesignMdLoading}
                onClick={() => void handleCopyDesignMd()}
                className="mt-3 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-3.5 text-[13px] font-medium text-[var(--chat-ink)] transition-colors hover:border-[var(--chat-border-strong)] hover:bg-[var(--chat-control-hover)] disabled:opacity-60"
              >
                {isDesignMdLoading ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : isDesignMdCopied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                <span>
                  {isDesignMdCopied
                    ? isEn
                      ? "DESIGN.md Copied"
                      : "已复制 DESIGN.md"
                    : isEn
                      ? "Copy DESIGN.md"
                      : "复制 DESIGN.md 视觉规范"}
                </span>
              </button>
            ) : null}

            {shouldShowSections ? (
              <div className="mt-8">
                <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-[var(--chat-muted)]">
                  Sections
                </p>
                {hasArtworkSourceCode ? (
                  <ArtworkSourceButton
                    item={detail.item}
                    onMessage={onMessage}
                    variant="section"
                  />
                ) : (
                  <div
                    className="mt-3 flex h-10 w-full items-center justify-between rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-4 text-left text-[14px] font-semibold text-[var(--chat-ink)] shadow-[0_2px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-[var(--chat-border-strong)] hover:bg-[var(--chat-control-hover)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.22)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {isLocked ? (
                        <Lock className="h-4 w-4 text-[var(--chat-muted)]" />
                      ) : (
                        <Code2 className="h-4 w-4 text-[var(--chat-muted)]" />
                      )}
                      {detail.item.permanentlyUnlocked ? (isEn ? "Unlocked" : "已永久解锁") : isLocked ? (isEn ? "Member Prompt" : "受限提示词") : "Prompt"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex items-center gap-1.5 rounded-[6px] px-2 py-1 text-[12px] text-[var(--chat-muted)] transition-colors hover:bg-[var(--chat-control-hover)] hover:text-[var(--chat-ink)]"
                    >
                      {isLocked ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {isLocked ? (isEn ? "Unlock" : "解锁") : "Copy"}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </aside>

          <section
            className={cn(
              "min-w-0 bg-[var(--frontend-prompt-preview-stage-bg)]",
              detail.isVertical ? "h-full shrink-0 overflow-hidden" : "flex-1 self-start",
            )}
            style={{ aspectRatio: detail.imageAspectRatio }}
          >
            <div className="relative h-full w-full overflow-hidden bg-[var(--frontend-prompt-preview-panel-bg)]">
              {detail.item.videoUrl && !isVideoUnavailable ? (
                <video
                  controls
                  playsInline
                  preload="none"
                  poster={detail.item.image}
                  className="h-full w-full bg-black object-cover"
                  onError={() => setIsVideoUnavailable(true)}
                >
                  <source src={detail.item.videoUrl} type="video/mp4" />
                </video>
              ) : (
                <img
                  src={detail.item.image}
                  alt={isEn ? `${dialogTitle} UI preview` : `${dialogTitle} 作品预览`}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          </section>

          <DialogPrimitive.Close asChild>
            <button
              type="button"
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--chat-border)] bg-[var(--frontend-prompt-preview-close-bg)] text-[var(--chat-muted)] shadow-[0_14px_34px_rgba(0,0,0,0.12)] backdrop-blur-md transition-colors hover:border-[var(--chat-border-strong)] hover:bg-[var(--frontend-prompt-preview-close-hover)] hover:text-[var(--chat-ink)] sm:right-5 sm:top-5 dark:shadow-[0_14px_34px_rgba(0,0,0,0.34)]"
              aria-label={isEn ? "Close details" : "关闭提示词详情"}
              title={isEn ? "Close" : "关闭"}
            >
              <X className="h-5 w-5" />
            </button>
          </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function AnnouncementDetailOverlay({
  announcement,
  isLoading,
  onClose,
}: {
  announcement: AnnouncementVO | null;
  isLoading: boolean;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/38 px-4 py-6 backdrop-blur-sm">
      <section className="flex max-h-[min(720px,86dvh)] w-full max-w-[680px] flex-col overflow-hidden rounded-[22px] bg-[var(--chat-panel-bg)] shadow-[0_28px_90px_rgba(0,0,0,0.22)]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--chat-border)] px-5">
          <h2 className="min-w-0 truncate text-[16px] font-semibold text-[var(--chat-ink)]">
            {announcement?.title || "公告详情"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--chat-control-muted)] transition-colors hover:bg-[var(--chat-control-soft)] hover:text-[var(--chat-control-text)]"
            aria-label="关闭公告"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="image-studio-chat-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {isLoading ? (
            <div className="flex h-40 items-center justify-center gap-2 text-[13px] text-[var(--chat-muted)]">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              <span>公告加载中</span>
            </div>
          ) : (
            <div className="whitespace-pre-wrap text-[14px] leading-7 text-[var(--chat-ink)]">
              {getAnnouncementText(announcement?.content) || "暂无公告内容"}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function FrontendPromptHomeView({
  hotDays,
  onHotDaysChange,
  isLoading,
  items,
  onMessage,
  onPromptCopy,
  onPromptOpen,
  recentThreeDaysCount,
  totalCount,
  error,
  onRetry,
  onBrowse,
}: {
  hotDays: number;
  onHotDaysChange: (days: number) => void;
  isLoading: boolean;
  items: SiteItem[];
  onMessage: (message: string) => void;
  onPromptCopy: (item: SiteItem) => Promise<boolean>;
  onPromptOpen: (item: SiteItem, imageAspectRatio: number) => Promise<boolean>;
  recentThreeDaysCount: number;
  totalCount: number;
  error: string;
  onRetry: () => void;
  onBrowse: () => void;
}) {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const navigate = useNavigate();
  const hasRecentUpdates = recentThreeDaysCount > 0;
  const countFmt = isEn ? "en-US" : "zh-CN";
  const stats = [
    {
      label: isEn ? "Total Visual References" : "当前组件数量",
      value: totalCount.toLocaleString(countFmt),
      description: isEn
        ? "Curated frontend pages, components, and GLSL shaders"
        : "当前系统已收录的前端组件数量",
      tone: "bg-[var(--chat-stat-green-bg)]",
    },
    hasRecentUpdates
      ? {
          label: isEn ? "Updated in 3 Days" : "近 3 天更新",
          value: recentThreeDaysCount.toLocaleString(countFmt),
          description: isEn
            ? "Fresh visual references added or refined in the past 72 hours"
            : "最近三天新发布或更新的组件数量",
          tone: "bg-[var(--chat-stat-blue-bg)]",
        }
      : {
          label: isEn ? "Featured Showcase" : "本期精选展示",
          value: (items.length || 20).toLocaleString(countFmt),
          description: isEn
            ? "Hover for 60fps previews, copy DESIGN.md specs, or download source"
            : "支持悬停预览动效、一键复制提示词与下载源码",
          tone: "bg-[var(--chat-stat-blue-bg)]",
        },
  ];
  const sectionTitle =
    hotDays === 7
      ? (isEn ? "Trending (7 Days)" : "近 7 天热门组件")
      : hotDays === 30
        ? (isEn ? "Trending (30 Days)" : "近 30 天热门组件")
        : hasRecentUpdates
          ? (isEn ? "Recently Updated" : "最近更新组件")
          : (isEn ? "Latest Drops" : "最新上架组件");
  const sectionSubtitle =
    hotDays > 0
      ? (isEn ? "Ranked by real copy, save, and preview engagement" : "按全站真实复制、收藏与浏览热度实时排序")
      : hasRecentUpdates
        ? (isEn ? "Most recently updated components and DESIGN.md specs" : "最近更新的组件和对应提示词会优先展示在这里")
        : (isEn ? "Newest visual references — switch trending charts or browse the full library" : "展示最新发布的组件与提示词，可切换热门榜单或浏览全部资源");

  return (
    <section
      className="flex w-full"
      style={{ minHeight: "calc((100dvh * var(--chat-page-compensation)) - 2rem)" }}
    >
      <div className="relative flex min-h-0 w-full flex-col overflow-hidden rounded-[24px] border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] shadow-[var(--chat-panel-shadow)]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-transparent px-5 sm:px-6">
          <div className="flex h-full items-center gap-6 text-[15px] font-semibold text-[var(--chat-ink)]">
            <span className="relative flex h-full items-center">
              {isEn ? "Overview" : "首页概览"}
              <span className="absolute bottom-0 left-1/2 h-[2px] w-6 -translate-x-1/2 rounded-full bg-[var(--chat-ink)]" />
            </span>
          </div>
          <button
            type="button"
            onClick={onBrowse}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-3 text-[12px] font-semibold text-[var(--chat-ink)] transition-colors hover:bg-[var(--chat-control-hover)]"
          >
            <span>{isEn ? "Browse All" : "浏览全部资源"}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col px-5 pb-8 pt-8 sm:px-6 lg:px-8 lg:pt-10">
          <div className="mx-auto w-full max-w-[1120px]">
            <div className="group relative isolate min-h-[170px] overflow-hidden rounded-[22px] border border-white/10 bg-[#07080c] shadow-[0_22px_60px_rgba(0,0,0,0.28)] sm:min-h-[186px]">
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-95 transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at 76% 52%, rgba(41,171,255,.96) 0%, rgba(24,99,239,.82) 21%, rgba(20,48,132,.78) 44%, rgba(3,8,24,.98) 75%), repeating-linear-gradient(90deg, rgba(151,220,255,.16) 0 1px, transparent 1px 7px)",
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(3,5,10,.98) 0%, rgba(3,5,10,.9) 38%, rgba(3,5,10,.28) 72%, rgba(3,5,10,.08) 100%)",
                }}
              />
              <div
                aria-hidden="true"
                className="absolute -right-12 -top-32 h-[430px] w-[560px] rotate-[8deg] opacity-70 blur-[0.4px]"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(90deg, transparent 0 5px, rgba(132,218,255,.32) 5px 7px, transparent 7px 12px)",
                  maskImage: "linear-gradient(90deg, transparent, black 20%, black 82%, transparent)",
                }}
              />

              <div className="relative z-10 flex min-h-[170px] flex-col items-start justify-center px-6 py-6 sm:min-h-[186px] sm:px-9 lg:px-11">
                <div className="flex items-center gap-2.5 text-white">
                  <img src="/images/ownai-logo.webp" alt="" className="h-6 w-6 object-contain" />
                  <span className="text-[12px] font-semibold uppercase tracking-[0.16em] text-white/82">
                    OwnAI Design
                  </span>
                </div>
                <h2 className="mt-3 max-w-[660px] text-[23px] font-semibold leading-tight tracking-[-0.025em] text-white sm:text-[30px]">
                  {isEn
                    ? "Copy any website UI & component design in one click"
                    : "一键复制任意网站中你喜欢的界面和组件UI设计"}
                </h2>
                <p className="mt-2 max-w-[650px] text-[13px] leading-6 text-white/68 sm:text-[14px]">
                  {isEn
                    ? "Hover and pick any DOM section to generate clean, structured prompts ready for Claude, Cursor, Codex, or Lovable."
                    : "悬停并选中网页元素，快速生成可交给 Claude、Cursor、Lovable 或 Gemini 的复刻提示。"}
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/ownai-design")}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-full bg-white px-5 text-[13px] font-semibold text-[#111318] shadow-[0_8px_24px_rgba(0,0,0,0.2)] transition-transform hover:-translate-y-0.5"
                >
                  <span>{isEn ? "Try Now" : "立即试用"}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-8 grid w-full max-w-[1120px] gap-4 lg:grid-cols-2">
            {stats.map((item) => (
              <article
                key={item.label}
                className={cn(
                  "min-h-[140px] rounded-[20px] px-5 py-5 sm:px-6 sm:py-6",
                  item.tone,
                )}
              >
                <p className="text-[15px] font-semibold text-[var(--chat-ink)]">
                  {item.label}
                </p>
                <div className="mt-5 flex items-end justify-between gap-4">
                  <p className="text-[56px] font-semibold leading-none tracking-[0.01em] text-[var(--chat-ink)]">
                    {item.value}
                  </p>
                  <p className="max-w-[220px] pb-1 text-right text-[12px] leading-5 text-[var(--chat-muted)]">
                    {item.description}
                  </p>
                </div>
              </article>
            ))}
          </div>

          <section className="mt-8 w-full">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-[17px] font-semibold text-[var(--chat-ink)]">
                  {sectionTitle}
                </h3>
                <p className="mt-1 text-[13px] text-[var(--chat-muted)]">
                  {sectionSubtitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                {[
                  { value: 0, label: hasRecentUpdates ? (isEn ? "Recent" : "最近更新") : (isEn ? "Latest" : "最新上架") },
                  { value: 7, label: isEn ? "7d Hot" : "7天热门" },
                  { value: 30, label: isEn ? "30d Hot" : "30天热门" },
                ].map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => onHotDaysChange(tab.value)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center rounded-[8px] px-3 text-[12px] font-semibold transition-colors",
                      hotDays === tab.value
                        ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-ink)]"
                        : "text-[var(--chat-muted)] hover:bg-[var(--chat-control-soft)] hover:text-[var(--chat-ink)]",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              {isLoading ? (
                <PromptMasonry
                  getItemHeight={(index) => isVerticalCategoryPromptCard(index) ? 2 : 1}
                >
                  {Array.from({ length: 6 }).map((_, index) => (
                    <PromptCardSkeleton key={index} index={index} />
                  ))}
                </PromptMasonry>
              ) : items.length ? (
                <>
                  <PromptMasonry
                    getItemHeight={(index) =>
                      getPromptCardEstimatedHeight(items[index], index)
                    }
                  >
                    {items.map((item, index) => (
                      <PromptCard
                        key={item.id}
                        item={item}
                        index={index}
                        onCopy={onPromptCopy}
                        onMessage={onMessage}
                        onOpen={onPromptOpen}
                      />
                    ))}
                  </PromptMasonry>
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={onBrowse}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-bg)] px-5 text-[13px] font-semibold text-[var(--chat-control-text)] transition-colors hover:bg-[var(--chat-control-hover)]"
                    >
                      <span>
                        {isEn
                          ? `Browse all ${totalCount > 0 ? totalCount.toLocaleString("en-US") : ""} assets`
                          : `浏览全部 ${totalCount > 0 ? `${totalCount.toLocaleString("zh-CN")} 个` : ""}组件资源`}
                      </span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <EmptyState
                  title={error ? (isEn ? "Unable to load overview" : "概览暂时无法加载") : totalCount ? (isEn ? "No recent updates" : "最近暂无更新") : (isEn ? "Preparing library" : "资源正在准备中")}
                  message={error || (totalCount ? (isEn ? "Explore the full catalog to view all published references." : "已收录的资源仍可正常浏览，去看看全部内容吧") : (isEn ? "New references will appear here once published." : "新资源上架后，会展示在这里"))}
                  action={<button type="button" className="mt-4 h-9 rounded-md border border-[var(--chat-border)] px-4 text-[13px] text-[var(--chat-ink)]" onClick={error ? onRetry : onBrowse}>{error ? (isEn ? "Retry" : "重新加载") : (isEn ? "Browse All" : "浏览全部资源")}</button>}
                />
              )}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}

export function FrontendPromptLibraryPage() {
  const requestUnlock = usePromptUnlock();
  const navigate = useNavigate();
  const location = useLocation();
  const { promptId } = useParams<{ promptId?: string }>();
  const [activeView, setActiveView] = useState<FrontendPromptView>("home");
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("");
  const [categories, setCategories] = useState<FrontendPromptCategory[]>([]);
  const [items, setItems] = useState<SiteItem[]>([]);
  const [favoriteItems, setFavoriteItems] = useState<SiteItem[]>([]);
  const [favoriteSubTab, setFavoriteSubTab] = useState<"artwork" | "prompt" | "component" | "icon">("artwork");
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [categorySearchText, setCategorySearchText] = useState("");
  const [promptDetail, setPromptDetail] = useState<PromptDetailState | null>(null);
  const [hotDays, setHotDays] = useState(0);
  const [memberFilter, setMemberFilter] = useState<"all" | "free" | "member">("all");
  useResourceView(promptDetail?.item.sourceType === "artwork" ? "artwork" : "image_prompt", promptDetail?.item.id);
  const [homeOverviewItems, setHomeOverviewItems] = useState<SiteItem[]>([]);
  const [homeLatestItems, setHomeLatestItems] = useState<SiteItem[]>([]);
  const [homeHotDays, setHomeHotDays] = useState(0);
  const [homeTotalCount, setHomeTotalCount] = useState(0);
  const [homeRecentThreeDaysCount, setHomeRecentThreeDaysCount] = useState(0);
  const [isHomeOverviewLoading, setIsHomeOverviewLoading] = useState(true);
  const [homeOverviewError, setHomeOverviewError] = useState("");
  const [homeOverviewReload, setHomeOverviewReload] = useState(0);
  const [latestAnnouncement, setLatestAnnouncement] =
    useState<AnnouncementVO | null>(null);
  const [latestAnnouncementUnreadCount, setLatestAnnouncementUnreadCount] = useState(0);
  const [announcementDetail, setAnnouncementDetail] =
    useState<AnnouncementVO | null>(null);
  const [isAnnouncementDetailOpen, setIsAnnouncementDetailOpen] = useState(false);
  const [isAnnouncementDetailLoading, setIsAnnouncementDetailLoading] = useState(false);
  const promptDetailRef = useRef(promptDetail);
  promptDetailRef.current = promptDetail;
  const previousPromptIdRef = useRef(promptId);
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const routedArtwork =
    promptId && promptDetail?.item.sourceType === "artwork" && promptDetail.item.id === promptId
      ? promptDetail.item
      : null;

  useDocumentMeta(
    routedArtwork
      ? isEn
        ? `${routedArtwork.titleEn || routedArtwork.title} — Frontend UI Prompt & Live Preview | OwnAI`
        : `${routedArtwork.titleEn ? `${routedArtwork.titleEn} (${routedArtwork.title})` : routedArtwork.title} · 前端提示词 · OwnAI`
      : isEn
        ? "Frontend UI Prompt Library — 1,200+ Landing Pages, SaaS Dashboards, Components & Shaders | OwnAI"
        : "前端提示词库｜网页 UI、组件与交互提示词 · OwnAI",
    routedArtwork
      ? (isEn
          ? routedArtwork.summaryEn || routedArtwork.description
          : routedArtwork.description || routedArtwork.summaryEn) ||
        (isEn
          ? "Curated frontend UI prompt with live preview and React/Tailwind code specs for Codex, Google Antigravity, Claude Code & Cursor."
          : "附真实渲染效果的前端 UI 提示词与设计规范，深度适配 Codex、Antigravity、Claude 与 Cursor。")
      : (isEn
        ? "Browse 1,200+ production-ready frontend UI prompts, React/Tailwind source bundles, and GLSL shaders for Codex, Google Antigravity, Claude Code, and Cursor with live visual previews."
        : "按页面类型与风格浏览 OwnAI 前端提示词，全面适配 Codex、Antigravity、Claude 与 Cursor，每条附真实渲染效果；免费提示词可直接复制全文。"),
    {
      canonical: routedArtwork
        ? `https://ownai.icu/prompts/${routedArtwork.id}`
        : "https://ownai.icu/frontend-prompts",
      image: routedArtwork?.image || "https://ownai.icu/images/design-everything-dark-bg.png",
      ogLocale: isEn ? "en_US" : "zh_CN",
      type: routedArtwork ? "article" : "website",
    },
  );

  // Deep link: /prompts/:promptId opens the detail dialog over the library.
  useEffect(() => {
    if (!promptId) {
      return;
    }
    const current = promptDetailRef.current;
    if (current?.item.sourceType === "artwork" && current.item.id === promptId) {
      return;
    }

    const controller = new AbortController();
    void getArtworkDetail(promptId, { signal: controller.signal })
      .then((detail) => {
        const item = normalizeArtworkToSiteItem(detail);
        const imageAspectRatio = item.imageAspectRatio || 16 / 10;
        setPromptDetail({
          imageAspectRatio,
          isVertical: imageAspectRatio < 1,
          item,
          promptContent: detail.promptContent ?? "",
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setMessage(
          error instanceof RequestError && [40000, 40101, 40400].includes(error.code ?? 0)
            ? "提示词不存在或已下线"
            : error instanceof RequestError
              ? error.message
              : "提示词加载失败",
        );
        navigate("/frontend-prompts", { replace: true });
      });

    return () => controller.abort();
  }, [promptId]);

  // Browser back from /prompts/:id closes the dialog.
  useEffect(() => {
    if (previousPromptIdRef.current && !promptId) {
      setPromptDetail((current) => (current?.item.sourceType === "artwork" ? null : current));
    }
    previousPromptIdRef.current = promptId;
  }, [promptId]);

  useEffect(() => {
    const controller = new AbortController();

    void listFrontendCategoryNavigation({ signal: controller.signal })
      .then((nextCategories) => {
        setCategories(nextCategories);
        setActiveCategory((currentCategory) =>
          currentCategory && findCategoryById(nextCategories, currentCategory)
            ? currentCategory
            : "",
        );
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    let isActive = true;

    async function loadHomeAnnouncement() {
      try {
        const [announcementResult, unreadCountResult] = await Promise.allSettled([
          listAnnouncements({
            current: 1,
            pageSize: 1,
          }),
          getUnreadAnnouncementCount(),
        ]);

        if (!isActive) {
          return;
        }

        if (announcementResult.status === "fulfilled") {
          setLatestAnnouncement(announcementResult.value?.records?.[0] ?? null);
        } else {
          setLatestAnnouncement(null);
        }

        if (unreadCountResult.status === "fulfilled") {
          setLatestAnnouncementUnreadCount(Math.max(0, unreadCountResult.value));
        } else {
          setLatestAnnouncementUnreadCount(0);
        }
      } catch {
        if (isActive) {
          setLatestAnnouncement(null);
          setLatestAnnouncementUnreadCount(0);
        }
      }
    }

    void loadHomeAnnouncement();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    setIsHomeOverviewLoading(true);
    setHomeOverviewError("");

    async function loadHomeOverviewData() {
      try {
        const overview = await getArtworkHomeOverview({ signal: controller.signal });
        let latestItems: SiteItem[] = overview.items;
        if (latestItems.length === 0) {
          const fallback = await listHomeArtworks({
            current: 1,
            pageSize: PAGE_SIZE,
            hotDays: 0,
            signal: controller.signal,
          });
          latestItems = fallback.items;
        }
        if (controller.signal.aborted) {
          return;
        }
        setHomeLatestItems(latestItems);
        setHomeTotalCount(overview.totalCount ?? latestItems.length);
        setHomeRecentThreeDaysCount(overview.recentThreeDaysCount ?? 0);
        if (homeHotDays === 0) {
          setHomeOverviewItems(latestItems);
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setHomeOverviewError(
          error instanceof RequestError ? error.message : "首页概览加载失败",
        );
      } finally {
        if (!controller.signal.aborted && homeHotDays === 0) {
          setIsHomeOverviewLoading(false);
        }
      }
    }

    void loadHomeOverviewData();

    return () => controller.abort();
  }, [homeOverviewReload]);

  useEffect(() => {
    if (homeHotDays === 0) {
      if (homeLatestItems.length > 0) {
        setHomeOverviewItems(homeLatestItems);
      }
      return;
    }

    const controller = new AbortController();
    setIsHomeOverviewLoading(true);
    setHomeOverviewError("");

    void listHomeArtworks({
      current: 1,
      pageSize: PAGE_SIZE,
      hotDays: homeHotDays,
      signal: controller.signal,
    })
      .then((result) => {
        setHomeOverviewItems(result.items.length > 0 ? result.items : homeLatestItems);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setHomeOverviewError(
          error instanceof RequestError ? error.message : "热门组件加载失败",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsHomeOverviewLoading(false);
        }
      });

    return () => controller.abort();
  }, [homeHotDays, homeLatestItems]);

  const loadItems = async (
    nextPage: number,
    options?: {
      signal?: AbortSignal;
      append?: boolean;
    },
  ) => {
    const append = Boolean(options?.append);

    if (append) {
      setIsFetchingMore(true);
    } else {
      setIsLoading(true);
      setItems([]);
    }

    setMessage(null);

    try {
      const activeFilter = findCategoryById(categories, activeCategory)?.filter;

      if (!activeFilter && activeCategory) {
        setCurrentPage(1);
        setHasMore(false);
        setItems([]);
        return;
      }

      const result = await listHomeArtworks({
        hotDays,
        categoryId: activeFilter?.categoryId,
        current: nextPage,
        memberOnly: memberFilter === "member" ? 1 : memberFilter === "free" ? 0 : undefined,
        pageSize: PAGE_SIZE,
        searchText: categorySearchText,
        signal: options?.signal,
        tagIdList: activeFilter?.tagId ? [activeFilter.tagId] : undefined,
      });

      const nextItems = result.items;

      setCurrentPage(result.current);
      setHasMore(result.hasMore);
      setItems((currentItems) => append ? [...currentItems, ...nextItems] : nextItems);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      setMessage(error instanceof RequestError ? error.message : "前端提示词加载失败");
    } finally {
      if (append) {
        setIsFetchingMore(false);
      } else {
        setIsLoading(false);
      }
    }
  };

  const loadFavorites = async (signal?: AbortSignal) => {
    setIsFavoriteLoading(true);
    setMessage(null);

    try {
      const result = await listMyArtworkFavorites(
        {
          current: 1,
          pageSize: 60,
        },
        { signal },
      );

      setFavoriteItems(result.items);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      setMessage(error instanceof RequestError ? error.message : "收藏加载失败");
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  useEffect(() => {
    if (activeView !== "library") {
      return;
    }

    const controller = new AbortController();

    void loadItems(1, { signal: controller.signal });

    return () => controller.abort();
  }, [activeCategory, activeView, categories, categorySearchText, hotDays, memberFilter]);

  useEffect(() => {
    if (activeView !== "favorites") {
      return;
    }

    const controller = new AbortController();

    void loadFavorites(controller.signal);

    return () => controller.abort();
  }, [activeView]);

  useEffect(() => {
    const updateArtworkItems = (change: {
      artworkId: string;
      favoriteCount?: number;
      isFavorited: boolean;
    }) => {
      const updateItems = (currentItems: SiteItem[]) =>
        currentItems.map((item) =>
          item.sourceType === "artwork" && String(item.id) === String(change.artworkId)
            ? {
                ...item,
                favorited: change.isFavorited,
                favoriteCount: change.favoriteCount ?? item.favoriteCount,
              }
            : item,
        );

      setItems(updateItems);
      setHomeOverviewItems(updateItems);
      setHomeLatestItems(updateItems);
      setFavoriteItems((currentItems) =>
        change.isFavorited
          ? updateItems(currentItems)
          : currentItems.filter(
              (item) => String(item.id) !== String(change.artworkId),
            ),
      );
    };

    const unsubscribeArtwork = subscribeArtworkFavoriteChange(updateArtworkItems);
    const unsubscribePromptAsset = subscribePromptAssetFavoriteChange((change) => {
      if (!change.isFavorited) {
        setFavoriteItems((currentItems) =>
          currentItems.filter((item) => String(item.id) !== String(change.promptAssetId)),
        );
      }
    });

    return () => {
      unsubscribeArtwork();
      unsubscribePromptAsset();
    };
  }, []);

  useEffect(() => subscribePromptAccess((unlocked) => {
    const update = (item: SiteItem): SiteItem => item.sourceType === "artwork" && item.id === String(unlocked.id)
      ? { ...item, canAccess: unlocked.canAccessPrompt, permanentlyUnlocked: unlocked.permanentlyUnlocked, pointsPrice: unlocked.pointsPrice }
      : item;
    setItems((items) => items.map(update));
    setHomeOverviewItems((items) => items.map(update));
    setHomeLatestItems((items) => items.map(update));
    setFavoriteItems((items) => items.map(update));
    setPromptDetail((current) => current && current.item.sourceType === "artwork" && current.item.id === String(unlocked.id)
      ? { ...current, item: update(current.item), promptContent: unlocked.promptContent ?? "" } : current);
  }), []);

  const loadPromptContent = async (item: SiteItem) => {
    return item.sourceType === "artwork"
      ? getArtworkPromptContent(item.id)
      : getPromptAssetPromptContent(item.id);
  };

  const openPromptDetail = async (
    item: SiteItem,
    imageAspectRatio: number,
  ) => {
    const isVertical = imageAspectRatio < 1;

    if (getArtworkAccessState(item) === "locked") {
      setPromptDetail({ imageAspectRatio, isVertical, item, promptContent: "" });
      return true;
    }

    try {
      const promptContent = await loadPromptContent(item);
      setPromptDetail({ imageAspectRatio, isVertical, item, promptContent });
      return true;
    } catch (error) {
      if (item.sourceType === "artwork" && error instanceof RequestError && [40101, 40300].includes(error.code ?? 0)) {
        setPromptDetail({ imageAspectRatio, isVertical, item: { ...item, canAccess: false }, promptContent: "" });
        return true;
      }
      setMessage(error instanceof RequestError ? error.message : "提示词加载失败");
      return false;
    }
  };

  const handlePromptOpen = async (item: SiteItem, imageAspectRatio: number) => {
    const opened = await openPromptDetail(item, imageAspectRatio);
    if (opened && item.sourceType === "artwork" && promptId !== item.id) {
      navigate(`/prompts/${item.id}`, { state: { fromLibrary: true } });
    }
    return opened;
  };

  const handlePromptClose = () => {
    setPromptDetail(null);
    if (!promptId) {
      return;
    }
    if ((location.state as { fromLibrary?: boolean } | null)?.fromLibrary) {
      navigate(-1);
    } else {
      navigate("/frontend-prompts", { replace: true });
    }
  };

  const handlePromptCopy = async (item: SiteItem) => {
    if (item.sourceType === "artwork" && getArtworkAccessState(item) === "locked") {
      await requestUnlock(item.id);
      return false;
    }
    try {
      const promptContent = await loadPromptContent(item);
      await navigator.clipboard.writeText(promptContent);
      void trackResource(item.sourceType === "artwork" ? "artwork" : "image_prompt", item.id, "copy");
      return true;
    } catch (error) {
      if (item.sourceType === "artwork" && error instanceof RequestError && [40101, 40300].includes(error.code ?? 0)) {
        await requestUnlock(item.id);
      } else {
        setMessage(error instanceof RequestError ? error.message : "提示词复制失败");
      }
      return false;
    }
  };

  const handleOpenAnnouncement = async () => {
    if (!latestAnnouncement?.id) {
      return;
    }

    setIsAnnouncementDetailOpen(true);
    setAnnouncementDetail(latestAnnouncement);
    setIsAnnouncementDetailLoading(true);

    try {
      const detail = await getAnnouncementDetail(latestAnnouncement.id);
      setAnnouncementDetail(detail || latestAnnouncement);

      if (isAnnouncementUnread(latestAnnouncement)) {
        await markAnnouncementRead(latestAnnouncement.id);
        setLatestAnnouncement((current) =>
          current?.id === latestAnnouncement.id
            ? {
                ...current,
                readStatus: true,
                readTime: current.readTime || new Date().toISOString(),
              }
            : current,
        );
        setLatestAnnouncementUnreadCount((count) => Math.max(0, count - 1));
      }
    } catch (error) {
      setMessage(error instanceof RequestError ? error.message : "公告详情加载失败");
    } finally {
      setIsAnnouncementDetailLoading(false);
    }
  };

  const handleViewChange = (view: FrontendPromptView) => {
    if (view === "favorites" && !getPersistedLoginUser()) {
      navigate("/auth/login", { state: { redirectTo: "/frontend-prompts" } });
      return;
    }
    setActiveView(view);
  };

  const mobileHeaderTitle = activeView === "favorites"
    ? (isEn ? "Saved" : "我的收藏")
    : (isEn ? "Frontend Visual Library" : "前端提示词库");
  const mobileHeaderDescription =
    activeView === "favorites"
      ? (isEn ? "Your saved visual references and prompts" : "已收藏的前端提示词")
      : (isEn ? "Browse reusable UI references & DESIGN.md specs by category" : "按分类浏览可复用的前端 UI 提示词");
  const activeLibraryCategory = activeCategory
    ? findCategoryById(categories, activeCategory)
    : null;
  const activeLibraryTitle = activeLibraryCategory
    ? translateTaxonomyName(activeLibraryCategory.name, locale)
    : (isEn ? "All Assets" : "全部资源");

  const renderPromptList = (
    promptItems: SiteItem[],
    options: {
      emptyMessage: string;
      isBusy: boolean;
      showLoadMore?: boolean;
    },
  ) => {
    return (
      <section className="px-5 pt-5 sm:px-6 lg:px-8">
        {options.isBusy ? (
          <PromptMasonry
            getItemHeight={(index) => isVerticalCategoryPromptCard(index) ? 2 : 1}
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <PromptCardSkeleton key={index} index={index} />
            ))}
          </PromptMasonry>
      ) : promptItems.length ? (
        <>
          <PromptMasonry
            getItemHeight={(index) =>
              getPromptCardEstimatedHeight(promptItems[index], index)
            }
          >
            {promptItems.map((item, index) => (
              <PromptCard
                key={item.id}
                item={item}
                index={index}
                onCopy={handlePromptCopy}
                onMessage={setMessage}
                onOpen={handlePromptOpen}
              />
            ))}
          </PromptMasonry>

          {options.showLoadMore && hasMore ? (
            <div className="mt-5 flex justify-center pb-5">
              <button
                type="button"
                onClick={() => void loadItems(currentPage + 1, { append: true })}
                disabled={isFetchingMore}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[var(--chat-border)] bg-[var(--chat-control-bg)] px-4 text-[13px] font-semibold text-[var(--chat-control-text)] transition-colors hover:bg-[var(--chat-control-hover)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isFetchingMore ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : null}
                <span>{isFetchingMore ? (isEn ? "Loading..." : "加载中") : (isEn ? "Load More" : "加载更多")}</span>
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <EmptyState message={message || options.emptyMessage} />
      )}
    </section>
    );
  };

  return (
    <div className="image-studio-chat-page frontend-prompt-page flex text-[var(--chat-ink)]">
      <FrontendPromptSidebar
        activeCategory={activeCategory}
        activeView={activeView}
        announcementUnreadCount={latestAnnouncementUnreadCount}
        categories={categories}
        isCollapsed={isSidebarCollapsed}
        onCategoryChange={(categoryId) => {
          setActiveCategory(categoryId);
          setActiveView("library");
        }}
        onAnnouncementUnreadCountChange={setLatestAnnouncementUnreadCount}
        onToggleCollapsed={() => setIsSidebarCollapsed((value) => !value)}
        onViewChange={handleViewChange}
      />

      <main className="image-studio-chat-scroll min-w-0 flex-1 overflow-y-auto px-3 pb-6 pt-3 sm:px-4 lg:px-4 lg:pb-6 lg:pt-4 2xl:px-5">
        <header className="mb-3 flex min-h-14 items-center gap-3 rounded-[14px] border border-[var(--chat-border)] bg-[var(--chat-panel-bg)] px-3 py-2.5 shadow-[var(--chat-panel-shadow)] lg:hidden">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--chat-border)] bg-[var(--chat-control-bg)] text-[var(--chat-control-text)] transition-colors hover:bg-[var(--chat-control-hover)]"
            aria-label="打开前端提示词导航"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-semibold text-[var(--chat-ink)]">{mobileHeaderTitle}</h1>
            <p className="mt-0.5 truncate text-[12px] text-[var(--chat-muted)]">{mobileHeaderDescription}</p>
          </div>
        </header>

        {activeView === "home" ? (
          <FrontendPromptHomeView
            hotDays={homeHotDays}
            onHotDaysChange={setHomeHotDays}
            error={homeOverviewError}
            onRetry={() => setHomeOverviewReload(value => value + 1)}
            onBrowse={() => { setActiveCategory(""); setActiveView("library"); }}
            isLoading={isHomeOverviewLoading}
            items={homeOverviewItems}
            onMessage={setMessage}
            onPromptCopy={handlePromptCopy}
            onPromptOpen={handlePromptOpen}
            recentThreeDaysCount={homeRecentThreeDaysCount}
            totalCount={homeTotalCount}
          />
        ) : activeView === "library" ? (
          <div className="min-h-full overflow-hidden rounded-[28px] bg-[var(--chat-panel-bg)] shadow-[var(--chat-panel-shadow)]">
            <header className="flex flex-col gap-3 border-b border-[var(--chat-border)] px-4 py-3 sm:min-h-14 sm:flex-row sm:items-center sm:px-5 sm:py-2.5">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-[16px] font-semibold text-[var(--chat-ink)]">
                  {activeLibraryTitle}
                </h1>
                <p className="mt-0.5 hidden text-[12px] text-[var(--chat-muted)] sm:block">
                  {isEn
                    ? "Preview UI references, copy prompts & DESIGN.md specs, download source, or inspect deconstructions"
                    : "浏览作品预览，复制提示词，下载源码或查看深度解构"}
                </p>
              </div>
              <label className="flex h-9 w-full min-w-0 items-center gap-2 rounded-[9px] bg-[var(--chat-control-soft)] px-3 text-[var(--chat-muted)] sm:max-w-[380px] sm:flex-[1.4]">
                <Search className="h-4 w-4 shrink-0 text-[var(--chat-muted)]" />
                <input
                  value={categorySearchText}
                  onChange={(event) => setCategorySearchText(event.target.value)}
                  aria-label={activeCategory ? (isEn ? "Search in this category" : "搜索当前分类提示词") : (isEn ? "Search all prompts" : "搜索全部提示词")}
                  placeholder={activeCategory ? (isEn ? "Search in this category..." : "搜索当前分类提示词") : (isEn ? "Search all references & prompts..." : "搜索全部提示词")}
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[var(--chat-ink)] placeholder:text-[var(--chat-input-placeholder)] focus:outline-none"
                />
              </label>
            </header>
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--chat-border)] px-4 py-2.5 sm:px-5">
              <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--chat-muted)]">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {isEn ? "Filter" : "筛选"}
              </span>
              <button
                type="button"
                onClick={() => setMemberFilter("all")}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                  memberFilter === "all"
                    ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-ink)]"
                    : "text-[var(--chat-muted)] hover:bg-[var(--chat-control-soft)]",
                )}
              >
                {isEn ? "All" : "全部"}
              </button>
              <button
                type="button"
                onClick={() => setMemberFilter("free")}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                  memberFilter === "free"
                    ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-ink)]"
                    : "text-[var(--chat-muted)] hover:bg-[var(--chat-control-soft)]",
                )}
              >
                {isEn ? "Free" : "免费"}
              </button>
              <button
                type="button"
                onClick={() => setMemberFilter("member")}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                  memberFilter === "member"
                    ? "bg-[var(--chat-sidebar-active)] text-[var(--chat-ink)]"
                    : "text-[var(--chat-muted)] hover:bg-[var(--chat-control-soft)]",
                )}
              >
                {isEn ? "Pass" : "会员专享"}
              </button>
              <Link
                to="/topics"
                className="ml-auto inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--chat-border)] bg-[var(--chat-control-soft)] px-2.5 text-[12px] font-medium text-[var(--chat-ink)] transition-colors hover:bg-[var(--chat-control-hover)]"
              >
                <span>{isEn ? "Topic Hubs (26)" : "专题导览 (26)"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="px-4 py-3 sm:px-5">
              <ResourceHotSort value={hotDays} onChange={setHotDays} appearance="panel" />
            </div>
            {renderPromptList(items, {
              emptyMessage: categorySearchText
                ? (isEn ? "No matching references found. Try another keyword." : "没有找到匹配内容，试试其他关键词")
                : (isEn ? "No references in this category yet." : "这个分类暂时没有资源，可以选择其他分类看看"),
              isBusy: isLoading,
              showLoadMore: true,
            })}
          </div>
        ) : (
          <div className="min-h-full overflow-hidden rounded-[28px] bg-[var(--chat-panel-bg)] shadow-[var(--chat-panel-shadow)]">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--chat-border)] px-5 sm:px-6">
              <div className="flex h-full items-center gap-6 text-[14px] font-semibold text-[var(--chat-ink)]">
                {[
                  { key: "artwork", label: isEn ? "Full Works" : "完整作品" },
                  { key: "prompt", label: isEn ? "Prompts" : "提示词" },
                  { key: "component", label: isEn ? "Components" : "组件" },
                  { key: "icon", label: isEn ? "Media & Icons" : "图片视频图标素材" },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFavoriteSubTab(tab.key as typeof favoriteSubTab)}
                    className={cn(
                      "relative flex h-full cursor-pointer items-center transition-colors",
                      favoriteSubTab === tab.key
                        ? "font-bold text-[var(--chat-ink)]"
                        : "text-[var(--chat-muted)] hover:text-[var(--chat-ink)]"
                    )}
                  >
                    {tab.label}
                    {favoriteSubTab === tab.key && (
                      <span className="absolute bottom-0 left-1/2 h-[2px] w-8 -translate-x-1/2 rounded-full bg-[var(--chat-ink)]" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {favoriteSubTab === "artwork" ? (
              renderPromptList(favoriteItems, {
                emptyMessage: isEn ? "You haven't saved any full works yet." : "你还没有收藏完整作品。",
                isBusy: isFavoriteLoading,
              })
            ) : (
              <DeconstructionFavoriteView
                assetType={favoriteSubTab}
                onMessage={setMessage}
              />
            )}
          </div>
        )}
      </main>

      <Sheet open={isMobileSidebarOpen} onOpenChange={setIsMobileSidebarOpen}>
        <SheetContent
          side="left"
          className="image-studio-chat-sheet image-studio-chat-sidebar w-[min(88vw,300px)] overflow-hidden border-[var(--chat-sidebar-border)] bg-[var(--chat-sidebar-bg)] p-0 text-[var(--chat-sidebar-text)] shadow-none [&>button]:hidden"
        >
          <SheetTitle className="sr-only">前端提示词导航</SheetTitle>
          <SheetDescription className="sr-only">选择首页、收藏或前端提示词分类</SheetDescription>
          <FrontendPromptSidebar
            activeCategory={activeCategory}
            activeView={activeView}
            announcementUnreadCount={latestAnnouncementUnreadCount}
            categories={categories}
            isCollapsed={false}
            onCategoryChange={(categoryId) => {
              setActiveCategory(categoryId);
              setActiveView("library");
              setIsMobileSidebarOpen(false);
            }}
            onAnnouncementUnreadCountChange={setLatestAnnouncementUnreadCount}
            onToggleCollapsed={() => setIsMobileSidebarOpen(false)}
            onViewChange={(view) => {
              handleViewChange(view);
              setIsMobileSidebarOpen(false);
            }}
            variant="mobile"
          />
        </SheetContent>
      </Sheet>

      {message ? (
        <RequestErrorToast
          message={message}
          onClose={() => setMessage(null)}
          tone={
            message.includes("已复制") || message.toLowerCase().includes("copied")
              ? "success"
              : "error"
          }
          variant="chat"
        />
      ) : null}

      {promptDetail ? (
        <PromptDetailDialog
          detail={promptDetail}
          onClose={handlePromptClose}
          onMessage={setMessage}
        />
      ) : null}

      {isAnnouncementDetailOpen ? (
        <AnnouncementDetailOverlay
          announcement={announcementDetail}
          isLoading={isAnnouncementDetailLoading}
          onClose={() => setIsAnnouncementDetailOpen(false)}
        />
      ) : null}

      <Outlet />
    </div>
  );
}

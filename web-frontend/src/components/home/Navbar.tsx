import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CreditCard,
  Bell,
  BookOpen,
  Clapperboard,
  ChevronDown,
  Code2,
  House,
  Library,
  Mail,
  Menu,
  Moon,
  Newspaper,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TimerReset,
  Hash,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { listMemberPricePlans } from "@/lib/member";
import type { MemberPriceConfigPlan } from "@/lib/types";
import { AnnouncementPanel } from "@/components/home/AnnouncementPanel";
import { AuthenticatedUserMenu } from "@/components/home/AuthenticatedUserMenu";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  clearPersistedLoginUser,
  getPersistedLoginUser,
  logoutUser,
  updatePersistedLoginUser,
} from "@/lib/auth";
import { getUnreadAnnouncementCount } from "@/lib/announcement";
import { getAuthSessionEventName, isAuthStorageEvent } from "@/lib/auth-session";
import {
  compactButtonBase,
  compactButtonDanger,
  compactButtonPrimary,
  compactButtonSecondary,
} from "@/lib/buttonStyles";
import { usePreferredLocale } from "@/lib/locale";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { LoginUserVO } from "@/lib/types";

type NavItem = {
  id:
    | "home"
    | "frontendPrompts"
    | "imageStudio"
    | "videoBackground"
    | "playground"
    | "tutorials"
    | "profile"
    | "contact"
    | "pricing";
  label: string;
  icon: LucideIcon;
  to:
    | "/"
    | "/frontend-prompts"
    | "/image-studio-2"
    | "/video-backgrounds"
    | "/playground"
    | "/tutorials"
    | "/profile"
    | "/contact"
    | "/pricing";
};

const NAV_COPY = {
  "en-US": {
    home: "Home",
    frontendPrompts: "Frontend Prompts",
    imageStudio: "Image Prompts",
    videoBackground: "Motion Backgrounds",
    playground: "Visual Playground",
    promptLibrary: "Prompts",
    tutorials: "Tutorials",
    profile: "Community",
    contact: "Contact",
    pricing: "Pricing",
    login: "Log in",
    signup: "Sign up",
    membership: "Membership",
    signOut: "Sign out",
    announcementAvailable: "Announcement updates available",
    announcements: "Announcements",
    backToMenu: "Back",
    lightMode: "Light mode",
    darkMode: "Dark mode",
  },
  "zh-CN": {
    imageStudio: "图像提示词库",
    frontendPrompts: "前端提示词",
    videoBackground: "动效背景素材",
    playground: "视觉调参台",
    promptLibrary: "提示词库",
    tutorials: "VibeCoding教程",
    home: "首页",
    profile: "社区资讯",
    contact: "联系我们",
    pricing: "项目套餐",
    login: "登录",
    signup: "注册",
    membership: "会员等级",
    signOut: "退出登录",
    announcementAvailable: "有未读公告",
    announcements: "公告",
    backToMenu: "返回",
    lightMode: "浅色模式",
    darkMode: "深色模式",
  },
} as const;

type PersistedLoginUser = LoginUserVO & { userAccount?: string };

const memberLabelMap: Record<string, string> = {
  NORMAL: "Normal",
  MEMBER: "Member",
};

function getMemberLabel(memberLevel?: string) {
  if (!memberLevel) {
    return "Normal";
  }

  return memberLabelMap[memberLevel.toUpperCase()] ?? memberLevel;
}

function getUserDisplayName(user: PersistedLoginUser) {
  return (
    user.userName?.trim() ||
    user.userAccount?.trim() ||
    "DESIGN EVERYTHING MEMBER"
  );
}

function getUserSecondaryLabel(
  user: PersistedLoginUser,
  locale: "en-US" | "zh-CN",
) {
  const memberSuffix = locale === "zh-CN" ? "会员" : "member";

  return (
    user.userAccount?.trim() ||
    user.userProfile?.trim() ||
    `${getMemberLabel(user.memberLevel)} ${memberSuffix}`
  );
}

function getUserInitial(user: PersistedLoginUser) {
  return getUserDisplayName(user).charAt(0).toUpperCase() || "D";
}

function PromoCountdown({ locale }: { locale: "en-US" | "zh-CN" }) {
  const [countdown, setCountdown] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  }>({ days: 30, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const STORAGE_KEY = "ownai_pricing_countdown_end";
    let endTime = Number(localStorage.getItem(STORAGE_KEY));
    const now = Date.now();
    if (!endTime || endTime <= now) {
      endTime = now + 30 * 24 * 60 * 60 * 1000;
      localStorage.setItem(STORAGE_KEY, String(endTime));
    }

    const calcTime = () => {
      const remaining = Math.max(0, endTime - Date.now());
      const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
      const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((remaining / (1000 * 60)) % 60);
      const seconds = Math.floor((remaining / 1000) % 60);
      setCountdown({ days, hours, minutes, seconds });
    };

    calcTime();
    const timer = window.setInterval(calcTime, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const hh = String(countdown.hours).padStart(2, "0");
  const mm = String(countdown.minutes).padStart(2, "0");
  const ss = String(countdown.seconds).padStart(2, "0");

  return (
    <span className="rounded bg-black/30 px-1.5 py-0.5 font-bold text-white tracking-wider">
      {locale === "en-US"
        ? `${countdown.days}d ${hh}h ${mm}m ${ss}s`
        : `${countdown.days}天 ${hh}时${mm}分${ss}秒`}
    </span>
  );
}

export function Navbar({ banner }: { banner?: ReactNode } = {}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { locale, toggleLocale } = usePreferredLocale();
  const { theme, toggleTheme } = useTheme();
  const normalizedPath =
    location.pathname === "/en"
      ? "/"
      : location.pathname.startsWith("/en/")
        ? location.pathname.slice(3)
        : location.pathname;
  const isAuthRoute = normalizedPath.startsWith("/auth/");
  const [activeId, setActiveId] = useState<string>("home");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isPromptMenuOpen, setIsPromptMenuOpen] = useState(false);
  const promptMenuRef = useRef<HTMLDivElement>(null);
  const promptTriggerRef = useRef<HTMLButtonElement>(null);
  const [isCommunityMenuOpen, setIsCommunityMenuOpen] = useState(false);
  const communityMenuRef = useRef<HTMLDivElement>(null);
  const communityTriggerRef = useRef<HTMLButtonElement>(null);
  const [loginUser, setLoginUser] = useState<PersistedLoginUser | null>(
    () => getPersistedLoginUser() as PersistedLoginUser | null,
  );
  const [unreadAnnouncementCount, setUnreadAnnouncementCount] = useState(0);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [isMobileAnnouncementView, setIsMobileAnnouncementView] = useState(false);
  const [campaignPlans, setCampaignPlans] = useState<MemberPriceConfigPlan[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    listMemberPricePlans({ signal: controller.signal })
      .then(setCampaignPlans)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const yearPlan = campaignPlans.find((p) => p.planType === "year");
  const lifetimePlan = campaignPlans.find((p) => p.planType === "lifetime");
  const formatPriceVal = (val?: number | null) => Number(val || 0).toFixed(2).replace(/\.00$/, "");
  const yearPriceText = yearPlan ? formatPriceVal(yearPlan.cashPrice) : "...";
  const lifetimePriceText = lifetimePlan ? formatPriceVal(lifetimePlan.cashPrice) : "...";
  const yearUsdText = yearPlan?.usdPrice ? formatPriceVal(yearPlan.usdPrice) : "39";
  const lifetimeUsdText = lifetimePlan?.usdPrice ? formatPriceVal(lifetimePlan.usdPrice) : "79";
  const copy = NAV_COPY[locale];
  const nextTheme = theme === "light" ? "dark" : "light";
  const desktopNavLabelClass = "whitespace-nowrap text-[14px] tracking-[-0.01em]";
  const mobileNavLabelClass = "text-[12px] tracking-[-0.01em]";
  const navItems: NavItem[] = [
    { id: "home", label: copy.home, icon: House, to: "/" },
    {
      id: "frontendPrompts",
      label: copy.frontendPrompts,
      icon: Code2,
      to: "/frontend-prompts",
    },
    {
      id: "imageStudio",
      label: copy.imageStudio,
      icon: Sparkles,
      to: "/image-studio-2",
    },
    {
      id: "videoBackground",
      label: copy.videoBackground,
      icon: Clapperboard,
      to: "/video-backgrounds",
    },
    {
      id: "playground",
      label: copy.playground,
      icon: SlidersHorizontal,
      to: "/playground",
    },
    {
      id: "tutorials",
      label: copy.tutorials,
      icon: BookOpen,
      to: "/tutorials",
    },
    { id: "pricing", label: copy.pricing, icon: CreditCard, to: "/pricing" },
    { id: "profile", label: copy.profile, icon: Newspaper, to: "/profile" },
  ];
  const promptLibraryItems = navItems.filter(item => ["frontendPrompts", "playground", "imageStudio", "videoBackground"].includes(item.id));
  const communityNewsItems = [
    {
      id: "updates",
      label: locale === "zh-CN" ? "动态" : "Updates",
      icon: Newspaper,
      to: "/profile?tab=news",
      requiresAuth: true,
    },
    {
      id: "codexReset",
      label: locale === "zh-CN" ? "Codex 重置" : "Codex Reset",
      icon: TimerReset,
      to: "/codex-reset",
      requiresAuth: false,
    },
    {
      id: "trafficTags",
      label: locale === "zh-CN" ? "流量标签" : "Traffic Tags",
      icon: Hash,
      to: "/traffic-tags",
      requiresAuth: false,
    },
  ] as const;
  const desktopNavItems = navItems.filter((item) => !["contact", "imageStudio", "videoBackground", "playground"].includes(item.id));
  const desktopContactItem = navItems.find((item) => item.id === "contact");
  const hasUnreadAnnouncements = unreadAnnouncementCount > 0;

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
    let isCurrent = true;
    const loginUserId = loginUser?.id;

    if (!loginUserId) {
      setUnreadAnnouncementCount(0);
      return () => {
        isCurrent = false;
      };
    }

    const fetchUnreadCount = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void getUnreadAnnouncementCount()
        .then((count) => {
          if (isCurrent) {
            setUnreadAnnouncementCount(Math.max(0, count));
          }
        })
        .catch(() => {
          if (isCurrent) {
            setUnreadAnnouncementCount(0);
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
      isCurrent = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loginUser?.id]);

  useEffect(() => {
    if (normalizedPath === "/profile" || normalizedPath === "/projects") {
      setActiveId("profile");
      return;
    }

    if (normalizedPath === "/pricing") {
      setActiveId("pricing");
      return;
    }

    if (normalizedPath === "/frontend-prompts") {
      setActiveId("frontendPrompts");
      return;
    }

    if (normalizedPath === "/image-studio" || normalizedPath === "/image-studio-2") {
      setActiveId("imageStudio");
      return;
    }

    if (normalizedPath === "/video-backgrounds") {
      setActiveId("videoBackground");
      return;
    }

    if (normalizedPath === "/playground") {
      setActiveId("playground");
      return;
    }

    if (normalizedPath.startsWith("/tutorials")) {
      setActiveId("tutorials");
      return;
    }

    if (normalizedPath === "/codex-reset" || normalizedPath === "/traffic-tags") {
      setActiveId("profile");
      return;
    }

    if (normalizedPath === "/contact") {
      setActiveId("contact");
      return;
    }

    if (isAuthRoute) {
      setActiveId("");
      return;
    }

    if (normalizedPath === "/") {
      setActiveId("home");
      return;
    }

    setActiveId("");
  }, [isAuthRoute, normalizedPath]);

  const highlightedId = hoveredId;

  const handleNavItemClick = (item: NavItem) => {
    if (
      (item.id === "profile" ||
        item.id === "frontendPrompts" ||
        item.id === "imageStudio") &&
      !loginUser
    ) {
      navigate("/auth/login", {
        state: {
          redirectTo: item.id === "imageStudio" ? "/" : item.to,
        },
      });
      setActiveId("");
      return;
    }

    if (item.to === "/" && location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setActiveId("home");
      return;
    }

    navigate(item.to);
    setActiveId(item.id);
  };

  const handleHomeClick = () => {
    if (location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setActiveId("home");
      return;
    }

    navigate("/");
    setActiveId("home");
  };

  const renderPromptLibrarySelect = (mobile = false) => {
    const selected = promptLibraryItems.find(item => item.id === activeId);
    if (!mobile) return (
      <div key="prompt-library" ref={promptMenuRef} className="relative shrink-0"
        onMouseEnter={() => { setIsPromptMenuOpen(true); setHoveredId(null); }}
        onMouseLeave={() => setIsPromptMenuOpen(false)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setIsPromptMenuOpen(false); }}
        onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); setIsPromptMenuOpen(false); promptTriggerRef.current?.focus(); }
          if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
            event.preventDefault(); setIsPromptMenuOpen(true);
            requestAnimationFrame(() => {
              const items = Array.from(promptMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);
              const index = items.indexOf(document.activeElement as HTMLButtonElement);
              const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : event.key === "ArrowDown" ? (index + 1) % items.length : (index <= 0 ? items.length : index) - 1;
              items[next]?.focus();
            });
          }
        }}>
        <button ref={promptTriggerRef} type="button" aria-haspopup="menu" aria-expanded={isPromptMenuOpen} aria-controls="desktop-prompt-library-menu"
          onClick={() => setIsPromptMenuOpen(open => !open)}
          className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15", selected || isPromptMenuOpen ? "text-[var(--hero-ink)]" : "text-[var(--hero-muted)]")}>
          <Library className="h-3.5 w-3.5" /><span className={desktopNavLabelClass}>{copy.promptLibrary}</span><ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isPromptMenuOpen && "rotate-180")} />
        </button>
        {isPromptMenuOpen && <div className="absolute left-0 top-full z-[70] min-w-[190px] pt-2">
          <div id="desktop-prompt-library-menu" role="menu" aria-label={copy.promptLibrary} className="rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 shadow-lg">
            {promptLibraryItems.map(item => {
              const Icon = item.icon;
              return <button key={item.id} role="menuitem" type="button" tabIndex={-1} onClick={() => { setIsPromptMenuOpen(false); handleNavItemClick(item); }}
                className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-[6px] px-3 text-left text-[var(--hero-ink)] hover:bg-[var(--hero-ink)]/[0.06] focus-visible:bg-[var(--hero-ink)]/[0.06] focus-visible:outline-none">
                <Icon className="h-3.5 w-3.5" /><span className="whitespace-nowrap text-[14px]">{item.label}</span>
              </button>;
            })}
          </div>
        </div>}
      </div>
    );
    return (
      <Select key="prompt-library" value={selected?.id || ""} onValueChange={value => {
        const item = promptLibraryItems.find(option => option.id === value);
        if (item) {
          handleNavItemClick(item);
          if (mobile) setIsMobileSheetOpen(false);
        }
      }}>
        <SelectTrigger
          aria-label={copy.promptLibrary}
          className={cn(
            "h-8 w-auto justify-between gap-1.5 border-transparent bg-transparent px-3 shadow-none hover:bg-[var(--hero-ink)]/[0.045]",
            mobile ? "w-full rounded-[8px] border-[var(--hero-ink)]/8 bg-[var(--hero-surface)]/80 px-2.5" : "rounded-full",
            selected || mobile ? "text-[var(--hero-ink)]" : "text-[var(--hero-muted)]",
          )}
        >
          <span className={cn("relative inline-flex items-center gap-1.5", mobile ? mobileNavLabelClass : desktopNavLabelClass)}>
            <Library className="h-3.5 w-3.5" />{copy.promptLibrary}
            {selected && !mobile && <span className="absolute bottom-[-2px] left-1/2 h-[2px] w-3 rounded-full bg-current opacity-80" />}
          </span>
        </SelectTrigger>
        <SelectContent className="min-w-[190px] rounded-[10px] border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 text-[var(--hero-ink)] shadow-lg" sideOffset={8}>
          {promptLibraryItems.map(item => {
            const Icon = item.icon;
            return <SelectItem key={item.id} value={item.id} className="min-h-9 rounded-[6px] py-2 text-[14px] data-[highlighted]:bg-[var(--hero-ink)]/[0.06]">
              <span className="inline-flex items-center gap-2 text-[14px]"><Icon className="h-3.5 w-3.5" />{item.label}</span>
            </SelectItem>;
          })}
        </SelectContent>
      </Select>
    );
  };

  const renderCommunityNewsSelect = (mobile = false) => {
    const selected = location.pathname === "/codex-reset"
      ? communityNewsItems[1]
      : location.pathname === "/traffic-tags"
        ? communityNewsItems[2]
      : location.pathname === "/profile" || location.pathname === "/projects"
        ? communityNewsItems[0]
        : undefined;

    const handleSelection = (item: (typeof communityNewsItems)[number]) => {
      if (item.requiresAuth && !loginUser) {
        navigate("/auth/login", { state: { redirectTo: item.to } });
        setActiveId("");
      } else {
        navigate(item.to);
        setActiveId("profile");
      }

      setIsCommunityMenuOpen(false);
      if (mobile) {
        setIsMobileSheetOpen(false);
      }
    };

    if (!mobile) {
      return (
        <div
          key="community-news"
          ref={communityMenuRef}
          className="relative shrink-0"
          onMouseEnter={() => {
            setIsCommunityMenuOpen(true);
            setHoveredId(null);
          }}
          onMouseLeave={() => setIsCommunityMenuOpen(false)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setIsCommunityMenuOpen(false);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setIsCommunityMenuOpen(false);
              communityTriggerRef.current?.focus();
            }
            if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
              event.preventDefault();
              setIsCommunityMenuOpen(true);
              requestAnimationFrame(() => {
                const items = Array.from(
                  communityMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || [],
                );
                const index = items.indexOf(document.activeElement as HTMLButtonElement);
                const next = event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? items.length - 1
                    : event.key === "ArrowDown"
                      ? (index + 1) % items.length
                      : (index <= 0 ? items.length : index) - 1;
                items[next]?.focus();
              });
            }
          }}
        >
          <button
            ref={communityTriggerRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={isCommunityMenuOpen}
            aria-controls="desktop-community-news-menu"
            onClick={() => setIsCommunityMenuOpen((open) => !open)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15",
              selected || isCommunityMenuOpen ? "text-[var(--hero-ink)]" : "text-[var(--hero-muted)]",
            )}
          >
            <Newspaper className="h-3.5 w-3.5" />
            <span className={desktopNavLabelClass}>{copy.profile}</span>
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isCommunityMenuOpen && "rotate-180")} />
          </button>
          {isCommunityMenuOpen ? (
            <div className="absolute left-0 top-full z-[70] min-w-[190px] pt-2">
              <div
                id="desktop-community-news-menu"
                role="menu"
                aria-label={copy.profile}
                className="rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 shadow-lg"
              >
                {communityNewsItems.map((item) => {
                  const Icon = item.icon;

                  return (
                    <button
                      key={item.id}
                      role="menuitem"
                      type="button"
                      tabIndex={-1}
                      onClick={() => handleSelection(item)}
                      className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-[6px] px-3 text-left text-[var(--hero-ink)] hover:bg-[var(--hero-ink)]/[0.06] focus-visible:bg-[var(--hero-ink)]/[0.06] focus-visible:outline-none"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap text-[14px]">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <Select
        key="community-news"
        value={selected?.id || ""}
        onValueChange={(value) => {
          const item = communityNewsItems.find((option) => option.id === value);

          if (!item) {
            return;
          }

          handleSelection(item);
        }}
      >
        <SelectTrigger
          aria-label={copy.profile}
          className={cn(
            "h-8 w-auto justify-between gap-1.5 border-transparent bg-transparent px-3 shadow-none hover:bg-[var(--hero-ink)]/[0.045]",
            mobile
              ? "w-full rounded-[8px] border-[var(--hero-ink)]/8 bg-[var(--hero-surface)]/80 px-2.5"
              : "rounded-full",
            selected || mobile ? "text-[var(--hero-ink)]" : "text-[var(--hero-muted)]",
          )}
        >
          <span className={cn("relative inline-flex items-center gap-1.5", mobile ? mobileNavLabelClass : desktopNavLabelClass)}>
            <Newspaper className="h-3.5 w-3.5" />
            {copy.profile}
            {selected && !mobile ? (
              <span className="absolute bottom-[-2px] left-1/2 h-[2px] w-3 rounded-full bg-current opacity-80" />
            ) : null}
          </span>
        </SelectTrigger>
        <SelectContent
          className="min-w-[190px] rounded-[10px] border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 text-[var(--hero-ink)] shadow-lg"
          sideOffset={8}
        >
          {communityNewsItems.map((item) => {
            const Icon = item.icon;

            return (
              <SelectItem
                key={item.id}
                value={item.id}
                className="min-h-9 rounded-[6px] py-2 text-[14px] data-[highlighted]:bg-[var(--hero-ink)]/[0.06]"
              >
                <span className="inline-flex items-center gap-2 text-[14px]">
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    );
  };

  const handleLoginClick = () => {
    navigate("/auth/login");
  };

  const handleSignupClick = () => {
    navigate("/auth/register");
  };

  const handleProfileUpgrade = () => {
    const item = navItems.find((navItem) => navItem.id === "pricing");

    if (!item) {
      return;
    }

    handleNavItemClick(item);
  };

  const handleOpenProfile = () => {
    const item = navItems.find((navItem) => navItem.id === "profile");

    if (!item) {
      return;
    }

    handleNavItemClick(item);
  };

  const handlePointBalanceChange = (pointBalance: number) => {
    setLoginUser((currentUser) => {
      if (!currentUser) {
        return currentUser;
      }

      return {
        ...currentUser,
        pointBalance,
      };
    });
    updatePersistedLoginUser({ pointBalance });
  };

  const handleSignOut = async () => {
    try {
      await logoutUser();
    } catch {
      // Always clear local session so the UI can complete sign-out gracefully.
    } finally {
      clearPersistedLoginUser();
      setLoginUser(null);
      setHoveredId(null);

      if (location.pathname === "/") {
        window.scrollTo({ top: 0, behavior: "smooth" });
        setActiveId("home");
        return;
      }

      navigate("/");
      setActiveId("home");
    }
  };

  const handleMcpClick = () => {
    navigate("/profile?tab=mcp");
  };

  const defaultBanner = (
    <aside
      aria-label={locale === "en-US" ? "Limited-time early bird offer" : "会员限时优惠"}
      onClick={() => navigate("/pricing")}
      className="group relative flex min-h-[36px] w-full cursor-pointer items-center justify-center overflow-hidden border-b border-white/20 bg-[linear-gradient(100deg,#7047eb_0%,#4d5ff0_38%,#2479e8_70%,#169ed8_100%)] px-3 py-1 text-center text-[12px] font-medium tracking-[0.02em] text-white shadow-[0_8px_30px_-14px_rgba(70,105,240,0.95)] transition-opacity hover:opacity-95 sm:text-[13px]"
    >
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5">
        {locale === "en-US" ? (
          <>
            <span className="font-semibold">Early Bird Offer:</span>
            <span>
              1-Year Pass <strong className="font-bold underline decoration-white/50">${yearUsdText}</strong> · Lifetime Access <strong className="font-bold underline decoration-white/50">${lifetimeUsdText}</strong>
              <span className="ml-1 text-[11px] text-white/75 line-through decoration-white/60">$199</span>
            </span>
          </>
        ) : (
          <>
            <span className="font-semibold">限时早鸟特惠：</span>
            <span>
              年费会员限时 <strong className="font-bold underline decoration-white/50">¥{yearPriceText}</strong> 元，终身会员限时 <strong className="font-bold underline decoration-white/50">¥{lifetimePriceText}</strong> 元
              <span className="ml-1 text-[11px] text-white/75 line-through decoration-white/60">原价 ¥598</span>
            </span>
          </>
        )}
        <span className="hidden sm:inline text-white/40">|</span>
        <span className="inline-flex items-center font-mono text-[12px] text-amber-200">
          <PromoCountdown locale={locale} />
        </span>
        <span className="hidden md:inline-flex items-center gap-0.5 text-[11px] text-white/90 underline decoration-white/50 group-hover:text-white">
          {locale === "en-US" ? "View Plans" : "立即查看"} &rarr;
        </span>
      </div>
      <span
        className="absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(90deg,transparent_8%,rgba(255,255,255,0.18)_50%,transparent_92%)]"
        aria-hidden="true"
      />
    </aside>
  );

  const activeBanner = banner !== undefined ? banner : defaultBanner;

  return (
    <>
      {normalizedPath !== "/" ? (
        <div className={cn("w-full shrink-0", activeBanner ? "h-[102px] sm:h-[100px]" : "h-16")} aria-hidden="true" />
      ) : (
        <div className={cn("w-full shrink-0", activeBanner ? "h-[36px]" : "h-0")} aria-hidden="true" />
      )}
      <header className="site-navbar fixed inset-x-0 top-0 z-50">
        {activeBanner}
        <div className="relative mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={handleHomeClick}
            className="inline-flex shrink-0 items-center gap-2.5 text-left text-[14px] font-medium text-[var(--hero-ink)]"
          >
            <span className="inline-flex h-9 w-11 items-center justify-center">
              <img
                src="/images/ownai-logo.webp"
                alt="OwnAI"
                className="h-8 w-auto object-contain drop-shadow-[0_8px_18px_rgba(91,125,210,0.16)]"
                draggable={false}
                decoding="async"
              />
            </span>
            <span className="home-ownai-wordmark hidden leading-none sm:block">
              ownai
            </span>
          </button>

          <nav
            className="hidden min-w-0 flex-1 items-center justify-center lg:flex"
            onMouseLeave={() => setHoveredId(null)}
          >
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--hero-ink)]/6 bg-[var(--hero-surface)]/66 p-1 backdrop-blur-[10px]">
              {desktopNavItems.map((item) => {
                if (item.id === "frontendPrompts") return renderPromptLibrarySelect();
                if (item.id === "profile") return renderCommunityNewsSelect();
                const Icon = item.icon;
                const isActive = activeId === item.id;
                const isHighlighted = highlightedId === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavItemClick(item)}
                    onMouseEnter={() => setHoveredId(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition-[color,transform] duration-[180ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15 xl:px-3",
                      isHighlighted || isActive
                        ? "text-[var(--hero-ink)]"
                        : "text-[var(--hero-muted)]",
                    )}
                  >
                    {isHighlighted ? (
                      <motion.span
                        layoutId="desktop-nav-highlight"
                        className="pointer-events-none absolute inset-0 rounded-full bg-[rgba(17,17,17,0.055)]"
                        transition={{
                          type: "spring",
                          stiffness: 440,
                          damping: 34,
                          mass: 0.62,
                        }}
                      />
                    ) : null}
                    <Icon className="relative z-[1] h-3.5 w-3.5" />
                    <span
                      className={cn(
                        "relative z-[1] inline-flex items-center",
                        desktopNavLabelClass,
                      )}
                    >
                      {item.label}
                      {isActive ? (
                        <span className="absolute left-1/2 bottom-[-2px] h-[2px] w-3 -translate-x-1/2 rounded-full bg-current opacity-80" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="flex shrink-0 items-center gap-2 xl:gap-2.5">
            {desktopContactItem ? (
              <button
                type="button"
                onClick={() => handleNavItemClick(desktopContactItem)}
                aria-current={activeId === desktopContactItem.id ? "page" : undefined}
                className={cn(
                  "hidden items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-[background-color,color,transform] duration-[180ms] hover:-translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15 lg:inline-flex",
                  activeId === desktopContactItem.id
                    ? "bg-[rgba(17,17,17,0.055)] text-[var(--hero-ink)]"
                    : "text-[var(--hero-muted)] hover:bg-[rgba(17,17,17,0.04)] hover:text-[var(--hero-ink)]",
                )}
              >
                <Mail className="h-3.5 w-3.5" />
                <span className={desktopNavLabelClass}>
                  {desktopContactItem.label}
                </span>
              </button>
            ) : null}

            {/* ⚡ MCP 助手常驻入口 - 高端极简极客胶囊 */}
            <button
              type="button"
              onClick={handleMcpClick}
              aria-label={locale === "en-US" ? "Open MCP Assistant" : "打开 MCP 助手"}
              className="group relative inline-flex items-center gap-1.5 rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)]/80 px-2.5 py-1 text-[12px] font-medium text-[var(--hero-ink)] transition-all duration-200 hover:-translate-y-[1px] hover:border-[var(--hero-ink)]/25 hover:bg-[var(--hero-ink)]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15 sm:px-3 sm:py-1.5"
            >
              <Sparkles className="h-3 w-3 opacity-80 transition-transform duration-300 group-hover:scale-110" />
              <span className="tracking-tight">{locale === "en-US" ? "MCP" : "MCP 助手"}</span>
              <span className="rounded-full bg-[var(--hero-ink)] px-1.5 py-[1px] font-mono text-[9px] font-medium tracking-wide text-[var(--hero-bg)] uppercase">
                NEW
              </span>
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={locale === "en-US" ? "Switch language to Chinese" : "切换语言为英文"}
              title={locale === "en-US" ? "切换到中文" : "Switch to English"}
              className="inline-flex h-8 items-center justify-center rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)]/80 px-2.5 text-[11px] font-semibold tracking-wide text-[var(--hero-ink)] transition-colors hover:bg-[var(--hero-ink)]/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15"
            >
              {locale === "en-US" ? "中文" : "EN"}
            </button>

            {loginUser ? (
              <AuthenticatedUserMenu
                hasUnreadAnnouncements={hasUnreadAnnouncements}
                onPointBalanceChange={handlePointBalanceChange}
                onUnreadAnnouncementCountChange={setUnreadAnnouncementCount}
                user={loginUser}
                onOpenProfile={handleOpenProfile}
                onUpgrade={handleProfileUpgrade}
                onSignOut={handleSignOut}
              />
            ) : (
              <>
                {location.pathname !== "/auth/login" ? (
                  <button
                    type="button"
                    onClick={handleLoginClick}
                    className="hidden items-center justify-center rounded-full px-3.5 py-1.5 font-medium text-[var(--hero-ink)] transition-colors hover:text-[var(--hero-ink)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/20 lg:inline-flex"
                  >
                    <span className={desktopNavLabelClass}>{copy.login}</span>
                  </button>
                ) : null}
                {location.pathname !== "/auth/register" ? (
                  <button
                    type="button"
                    onClick={handleSignupClick}
                    className="hidden items-center justify-center rounded-full bg-[var(--hero-ink)] px-4 py-1.5 font-medium text-[var(--hero-bg)] transition-all hover:-translate-y-[1px] hover:bg-[var(--hero-ink)]/90 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/20 lg:inline-flex"
                  >
                    <span className={desktopNavLabelClass}>{copy.signup}</span>
                  </button>
                ) : null}
              </>
            )}

            <Sheet
              open={isMobileSheetOpen}
              onOpenChange={(open) => {
                setIsMobileSheetOpen(open);

                if (!open) {
                  setIsMobileAnnouncementView(false);
                }
              }}
            >
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--hero-ink)]/8 bg-[var(--hero-surface)]/82 text-[var(--hero-ink)] transition-[background-color,border-color,transform] duration-[160ms] hover:-translate-y-[1px] hover:border-[var(--hero-ink)]/12 hover:bg-[var(--hero-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/20 lg:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-4 w-4" />
                  {loginUser && hasUnreadAnnouncements ? (
                    <span
                      className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#e5484d] ring-2 ring-[var(--hero-surface)]"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-[min(82vw,320px)] px-4 pb-5 pt-16"
              >
                <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                <SheetDescription className="sr-only">
                  Browse sections and open the collection library.
                </SheetDescription>

                {loginUser && isMobileAnnouncementView ? (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => setIsMobileAnnouncementView(false)}
                      className="inline-flex h-8 w-fit items-center gap-1.5 rounded-[8px] px-2 text-[12px] font-medium text-[var(--hero-muted)] transition-colors hover:bg-[var(--hero-ink)]/[0.045] hover:text-[var(--hero-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{copy.backToMenu}</span>
                    </button>
                    <AnnouncementPanel
                      onUnreadCountChange={setUnreadAnnouncementCount}
                      variant="mobile"
                    />
                  </div>
                ) : (
                  <>
                {loginUser ? (
                  <div className="mb-5 rounded-[18px] border border-[var(--hero-ink)]/8 bg-[var(--hero-surface)] p-3 shadow-[0_12px_28px_rgba(17,17,17,0.045)]">
                    <div className="flex items-center gap-2.5">
                      <span className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--hero-ink)] text-[14px] font-medium text-[var(--hero-bg)]">
                        {getUserInitial(loginUser)}
                        {hasUnreadAnnouncements ? (
                          <span
                            className="absolute -right-0.5 top-0 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--hero-surface)] text-[#e5484d] ring-1 ring-[var(--hero-ink)]/8"
                            aria-label={copy.announcementAvailable}
                          >
                            <Bell className="h-2.5 w-2.5" strokeWidth={2.3} />
                            <span
                              className="absolute right-0 top-0 h-1.5 w-1.5 rounded-full bg-[#e5484d] ring-1 ring-[var(--hero-surface)]"
                              aria-hidden="true"
                            />
                          </span>
                        ) : null}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium tracking-[-0.01em] text-[var(--hero-ink)]">
                          {getUserDisplayName(loginUser)}
                        </p>
                        <p className="truncate text-[12px] text-[var(--hero-muted)]">
                          {getUserSecondaryLabel(loginUser, locale)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-[12px] border border-[var(--hero-ink)]/8 bg-[var(--hero-surface)] px-3 py-2">
                      <span className="text-[12px] text-[var(--hero-muted)]">
                        {copy.membership}
                      </span>
                      <span className="text-[13px] font-medium text-[var(--hero-ink)]">
                        {getMemberLabel(loginUser.memberLevel)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsMobileAnnouncementView(true)}
                      className="mt-2 inline-flex h-8 w-full items-center justify-between rounded-[8px] border border-[var(--hero-ink)]/8 bg-[var(--hero-bg)] px-2.5 !text-[12px] !font-normal text-[var(--hero-ink)] transition-colors hover:bg-[var(--hero-ink)]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15"
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center">
                          <Bell className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                          {hasUnreadAnnouncements ? (
                            <span
                              className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#e5484d] ring-1 ring-[var(--hero-bg)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </span>
                        <span className={mobileNavLabelClass}>
                          {copy.announcements}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="mt-2 inline-flex h-8 w-full items-center justify-between rounded-[8px] border border-[var(--hero-ink)]/8 bg-[var(--hero-bg)] px-2.5 !text-[12px] !font-normal text-[var(--hero-ink)] transition-colors hover:bg-[var(--hero-ink)]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15"
                    >
                      <span className="inline-flex items-center gap-2">
                        {nextTheme === "light" ? (
                          <Sun className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                        )}
                        <span className={mobileNavLabelClass}>
                          {nextTheme === "light" ? copy.lightMode : copy.darkMode}
                        </span>
                      </span>
                    </button>

                    <SheetClose asChild>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className={cn(
                          compactButtonBase,
                          compactButtonDanger,
                          "mt-3 h-8 w-full rounded-[8px] px-2.5 !text-[12px] !font-normal",
                        )}
                      >
                        {copy.signOut}
                      </button>
                    </SheetClose>
                  </div>
                ) : null}

                <div className="flex flex-col items-stretch gap-1.5">
                  <div className="mb-1">
                    <SheetClose asChild>
                      <button
                        type="button"
                        onClick={handleMcpClick}
                        className="group flex w-full items-center justify-between rounded-[8px] border border-[var(--hero-border)] bg-[var(--hero-surface)] px-2.5 py-2 text-left text-[12px] font-medium text-[var(--hero-ink)] transition-colors hover:bg-[var(--hero-ink)]/[0.04]"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 opacity-80" />
                          <span>{locale === "en-US" ? "MCP Assistant" : "MCP 助手"}</span>
                        </span>
                        <span className="rounded-full bg-[var(--hero-ink)] px-1.5 py-[1px] font-mono text-[9px] font-medium text-[var(--hero-bg)] uppercase">
                          NEW
                        </span>
                      </button>
                    </SheetClose>
                  </div>
                  {desktopNavItems.map((item) => {
                    if (item.id === "frontendPrompts") return renderPromptLibrarySelect(true);
                    if (item.id === "profile") return renderCommunityNewsSelect(true);
                    const Icon = item.icon;
                    const isActive = activeId === item.id;

                    return (
                      <SheetClose asChild key={item.label}>
                        <button
                          type="button"
                          onClick={() => handleNavItemClick(item)}
                          className={cn(
                            "hover-fill inline-flex h-8 items-center gap-2 rounded-[8px] px-2.5 !text-[12px] !font-normal transition-[border-color,color] duration-[180ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15",
                            isActive
                              ? "border border-[var(--hero-ink)]/12 bg-[var(--hero-ink)]/[0.055] text-[var(--hero-ink)]"
                              : "border border-[var(--hero-ink)]/8 bg-[var(--hero-surface)]/80 text-[var(--hero-ink)]",
                          )}
                        >
                          <span className="hover-fill__bg" aria-hidden="true" />
                          <Icon className="relative z-[1] h-3 w-3" />
                          <span className={cn("relative z-[1]", mobileNavLabelClass)}>
                            {item.label}
                          </span>
                        </button>
                      </SheetClose>
                    );
                  })}
                </div>

                {!loginUser ? (
                  <div className="mt-6 flex flex-col gap-2.5 border-t border-[var(--hero-ink)]/8 pt-5">
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="inline-flex h-8 w-full items-center justify-between rounded-[8px] border border-[var(--hero-ink)]/8 bg-[var(--hero-surface)] px-2.5 !text-[12px] !font-normal text-[var(--hero-ink)] transition-colors hover:bg-[var(--hero-ink)]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/15"
                    >
                      <span className="inline-flex items-center gap-2">
                        {nextTheme === "light" ? (
                          <Sun className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                        )}
                        <span className={mobileNavLabelClass}>
                          {nextTheme === "light" ? copy.lightMode : copy.darkMode}
                        </span>
                      </span>
                    </button>
                    {location.pathname !== "/auth/login" ? (
                      <SheetClose asChild>
                        <button
                          type="button"
                          onClick={handleLoginClick}
                          className={cn(compactButtonBase, compactButtonSecondary, "h-8 w-full rounded-[8px] px-2.5 !text-[12px] !font-normal")}
                        >
                          <span className={mobileNavLabelClass}>{copy.login}</span>
                        </button>
                      </SheetClose>
                    ) : null}
                    {location.pathname !== "/auth/register" ? (
                      <SheetClose asChild>
                        <button
                          type="button"
                          onClick={handleSignupClick}
                          className={cn(compactButtonBase, compactButtonPrimary, "h-8 w-full rounded-[8px] px-2.5 !text-[12px] !font-normal focus-visible:ring-[#111111]/40")}
                        >
                          <span className={mobileNavLabelClass}>{copy.signup}</span>
                        </button>
                      </SheetClose>
                    ) : null}
                  </div>
                ) : null}
                  </>
                )}
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
    </>
  );
}

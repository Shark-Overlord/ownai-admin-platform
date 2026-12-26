import { useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { Check, CheckCircle2, Copy, CreditCard, Globe, LoaderCircle, Mail, MessageCircle, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Navbar } from "@/components/home/Navbar";
import { Footer } from "@/components/home/Footer";
import { contactContent } from "@/data/contact";
import { openAlipayCheckoutWindow, submitAlipayPaymentForm } from "@/lib/alipay-checkout";
import {
  getAuthSessionEventName,
  getPersistedAuthToken,
  getPersistedLoginUser,
  isAuthStorageEvent,
} from "@/lib/auth-session";
import { usePreferredLocale, type AppLocale } from "@/lib/locale";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { createCreemGuestPayment, createMemberPayment, listMemberPricePlans } from "@/lib/member";
import { clearMemberReturnPath, normalizeMemberReturnPath, persistMemberReturnPath } from "@/lib/member-return";
import { easeOutExpo, revealVariants, staggerContainer } from "@/lib/motion";
import { getCurrentLoginUser } from "@/lib/profile";
import type { MemberPriceConfigPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

type PaymentCurrency = "CNY" | "USD";

const DEFAULT_USD_PRICES: Record<MemberPriceConfigPlan["planType"], number> = {
  month: 9,
  year: 39,
  lifetime: 79,
};

const PLAN_COPY: Record<
  AppLocale,
  Record<
    MemberPriceConfigPlan["planType"],
    {
      name: string;
      billing: string;
      description: string;
      tone: "standard" | "recommended" | "professional";
      features: readonly string[];
      originalPriceLabel?: string;
    }
  >
> = {
  "zh-CN": {
    month: {
      name: "月费会员",
      billing: "一次性开通，30 天有效，不自动续费",
      description: "适合短期冲刺交付项目、选型组件库的开发者，30 天全站资源畅享。",
      tone: "standard",
      features: [
        "解锁全站会员专享 Prompt 完整提示词与解构说明",
        "商业级高阶组件、落地页与 Shader 完整源码包下载",
        "访问持续更新的前端设计资产与高清视频背景",
        "单月随用随走，一次性支付无任何自动续费风险",
      ],
    },
    year: {
      name: "年费会员",
      billing: "一次性开通，365 天有效，不自动续费",
      description: "专为独立开发者与前端工程师打造，365 天持续同步最新商业级 UI 资产。",
      tone: "recommended",
      features: [
        "包含月费会员全部全站源码与提示词下载特权",
        "解锁 OwnAI Design 官方 MCP 插件全年源码级检索接入",
        "全年每周上新组件、Shader 与提示词第一时间优先体验",
        "折合每天仅需 ¥0.35，高性价比主力之选",
      ],
    },
    lifetime: {
      name: "永久会员",
      billing: "一次性开通，永久有效",
      description: "一次买断终身受益，锁定未来全部资产更新，加入核心会员专属微信群。",
      tone: "professional",
      originalPriceLabel: "原价 ¥598",
      features: [
        "终身免费下载全站现存及未来新增全部源码资产",
        "终身解锁 OwnAI Design 插件全库检索与源码接入（不含第三方大模型算力消耗）",
        "加入【OwnAI 核心会员专属微信群】（资源互通、前沿同步）",
        "新组件与提示词许愿池投票及优先体验权",
        "一次买断永久有效，彻底告别后续任何续费支出",
      ],
    },
  },
  "en-US": {
    month: {
      name: "30-Day Pass",
      billing: "One-time payment · 30 days full access · No auto-renewal",
      description: "Built for developers shipping a sprint or evaluating production UI & shader references.",
      tone: "standard",
      features: [
        "Unlock all 1,200+ full UI prompts & structural deconstructions",
        "Download runnable React/HTML/Shader source code bundles",
        "Access curated HD loopable video backgrounds & visual assets",
        "Pay once for 30 days — zero recurring subscription risk",
      ],
    },
    year: {
      name: "1-Year Pass",
      billing: "One-time payment · 365 days full access · No auto-renewal",
      description: "Ideal for indie makers, agencies, and frontend engineers building all year round.",
      tone: "recommended",
      features: [
        "Everything in 30-Day Pass with 365 days of unlimited downloads",
        "Full-year access to the official OwnAI Design MCP plugin for Codex, Antigravity, Claude & Cursor",
        "Instant access to weekly new landing pages, components & GLSL shaders",
        "Commercial license for unlimited personal & client projects",
      ],
    },
    lifetime: {
      name: "Lifetime Access",
      billing: "Pay once · Unlimited access forever",
      description: "Lock in lifetime access to every existing and future OwnAI asset with a single payment.",
      tone: "professional",
      originalPriceLabel: "$199",
      features: [
        "Lifetime unlimited downloads of all current & future source code bundles",
        "Lifetime OwnAI Design MCP plugin repository & code retrieval access",
        "Priority component wishlist voting & early access to new drops",
        "Direct member community & priority email support",
        "One-time buyout — never pay another renewal fee again",
      ],
    },
  },
};

function formatPrice(value?: number | null) {
  return Number(value || 0).toFixed(2).replace(/\.00$/, "");
}

function createPaymentRequestId() {
  return globalThis.crypto?.randomUUID?.()
    ?? `pay_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

const PLAN_RANK = { month: 1, year: 2, lifetime: 3 } as const;

function PricingCard({
  plan,
  locale,
  currency,
  activePlanType,
  creatingPlanType,
  onPurchase,
}: {
  plan: MemberPriceConfigPlan;
  locale: AppLocale;
  currency: PaymentCurrency;
  activePlanType: MemberPriceConfigPlan["planType"] | null;
  creatingPlanType: MemberPriceConfigPlan["planType"] | null;
  onPurchase: (planType: MemberPriceConfigPlan["planType"]) => void;
}) {
  const isEn = locale === "en-US";
  const isUsd = currency === "USD";
  const copy = PLAN_COPY[locale][plan.planType];
  const isGradientPlan = copy.tone === "professional";
  const creating = creatingPlanType === plan.planType;
  const isCurrentPlan = activePlanType === plan.planType;
  const isDowngrade = activePlanType !== null && PLAN_RANK[plan.planType] < PLAN_RANK[activePlanType];
  const isLifetimeActive = activePlanType === "lifetime";
  const disabled = creatingPlanType !== null || isDowngrade || isLifetimeActive;

  const usdAmount = plan.usdPrice ?? DEFAULT_USD_PRICES[plan.planType];
  const displayAmount = isUsd ? formatPrice(usdAmount) : formatPrice(plan.cashPrice);

  const buttonLabel = isCurrentPlan
    ? plan.planType === "lifetime"
      ? (isEn ? "Lifetime Active" : "永久会员已生效")
      : (isEn ? "Extend Current Pass" : "续费当前套餐")
    : isDowngrade
      ? (isEn ? "Included in Current Pass" : "有效期内不可降级")
      : activePlanType
        ? (isEn ? "Upgrade Pass" : "升级套餐")
        : isUsd
          ? (isEn ? "Pay with Card / Apple Pay" : "国际卡 / Apple Pay 支付")
          : (isEn ? "Pay with Alipay (CNY)" : "支付宝购买");

  return (
    <motion.article
      data-tone={copy.tone}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.48, ease: easeOutExpo }}
      className="pricing-plan-card relative flex h-full flex-col rounded-[20px] px-6 py-7"
    >
      <div className="min-h-[92px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="font-display text-[1.45rem] font-semibold text-[var(--plan-text)]">{copy.name}</h3>
          {plan.planType === "year" ? (
            <span className="pricing-plan-badge inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold">
              {isEn ? "Popular" : "推荐"}
            </span>
          ) : null}
          {plan.planType === "lifetime" ? (
            <span className="inline-flex h-6 items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 text-[12px] font-semibold text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.18)]">
              {isEn ? "Early Bird" : "早鸟特惠"}
            </span>
          ) : null}
          {isCurrentPlan ? (
            <span className="inline-flex h-6 items-center rounded-full border border-[var(--plan-divider)] px-2.5 text-[12px] font-semibold">
              {isEn ? "Current" : "当前套餐"}
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-[14px] leading-6 text-[var(--plan-muted)]">{copy.description}</p>
      </div>
      <div className="my-6 border-t border-dashed border-[var(--plan-divider)]" />
      <div className="flex items-end gap-2">
        {isUsd ? (
          <span className="pb-1.5 text-[22px] font-semibold text-[var(--plan-text)]">$</span>
        ) : null}
        <span className="pricing-plan-price font-display text-[3.3rem] font-semibold leading-none text-[var(--plan-text)]">
          {displayAmount}
        </span>
        <span className="pb-1 text-[16px] font-semibold text-[var(--plan-text)]">
          {isUsd ? "USD" : "元"}
        </span>
        {plan.planType === "lifetime" ? (
          <span className="pb-1 text-[15px] font-medium text-[var(--plan-muted)] line-through decoration-white/40">
            {isUsd ? "$199" : "原价 ¥598"}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-[13px] leading-6 text-[var(--plan-muted)]">{copy.billing}</p>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPurchase(plan.planType)}
        className={cn(
          "pricing-plan-button mt-6 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] px-4 text-[14px] font-semibold disabled:cursor-wait disabled:opacity-60",
          isGradientPlan && "pricing-plan-button-gradient",
        )}
      >
        {creating ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <>
            {isUsd && !isCurrentPlan && !isDowngrade ? <CreditCard className="h-4 w-4" /> : null}
            <span>{buttonLabel}</span>
          </>
        )}
      </button>
      <ul className="mt-7 flex flex-col gap-3">
        {copy.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-[14px] leading-6 text-[var(--plan-muted)]">
            <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--plan-text)]" strokeWidth={2.2} />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </motion.article>
  );
}

export function PricingPage() {
  const navigate = useNavigate();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const [searchParams] = useSearchParams();
  const memberReturnPath = normalizeMemberReturnPath(searchParams.get("returnTo"));
  const [plans, setPlans] = useState<MemberPriceConfigPlan[]>([]);
  const [currency, setCurrency] = useState<PaymentCurrency>(() =>
    locale === "en-US" ? "USD" : "CNY",
  );
  const [currencyManuallySet, setCurrencyManuallySet] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creatingPlanType, setCreatingPlanType] = useState<MemberPriceConfigPlan["planType"] | null>(null);
  const paymentInFlight = useRef(false);
  const [loginUser, setLoginUser] = useState(() => getPersistedLoginUser());
  const [supportOpen, setSupportOpen] = useState(false);
  const [wechatCopied, setWechatCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [pendingPurchaseType, setPendingPurchaseType] = useState<MemberPriceConfigPlan["planType"] | null>(null);
  const [purchaseRulesAccepted, setPurchaseRulesAccepted] = useState(false);
  const [guestEmail, setGuestEmail] = useState("");
  const [guestEmailError, setGuestEmailError] = useState("");

  useEffect(() => {
    if (!currencyManuallySet) {
      setCurrency(locale === "en-US" ? "USD" : "CNY");
    }
  }, [currencyManuallySet, locale]);

  useEffect(() => {
    if (memberReturnPath) persistMemberReturnPath(memberReturnPath);
    else clearMemberReturnPath();
  }, [memberReturnPath]);

  const handleCopyWechat = async () => {
    await navigator.clipboard.writeText(contactContent.wechat);
    setWechatCopied(true);
    window.setTimeout(() => setWechatCopied(false), 1800);
  };

  const handleCopyEmail = async () => {
    await navigator.clipboard.writeText(contactContent.email);
    setEmailCopied(true);
    window.setTimeout(() => setEmailCopied(false), 1800);
  };

  useEffect(() => {
    const controller = new AbortController();
    listMemberPricePlans({ signal: controller.signal })
      .then((nextPlans) => {
        if (!controller.signal.aborted) {
          setPlans(nextPlans);
        }
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : (isEn ? "Failed to load membership plans" : "套餐加载失败"));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [isEn]);

  useEffect(() => {
    if (!getPersistedAuthToken()) {
      return;
    }
    const controller = new AbortController();
    getCurrentLoginUser({ signal: controller.signal })
      .then(setLoginUser)
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const syncLoginUser = () => setLoginUser(getPersistedLoginUser());
    const handleStorage = (event: StorageEvent) => {
      if (isAuthStorageEvent(event)) {
        syncLoginUser();
      }
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener(getAuthSessionEventName(), syncLoginUser);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(getAuthSessionEventName(), syncLoginUser);
    };
  }, []);

  const orderedPlans = useMemo(() => {
    const order = { month: 1, year: 2, lifetime: 3 };
    return [...plans].sort((a, b) => order[a.planType] - order[b.planType]);
  }, [plans]);

  const activePlanType = useMemo<MemberPriceConfigPlan["planType"] | null>(() => {
    if (loginUser?.memberLevel?.toLowerCase() !== "member") {
      return null;
    }
    const planType = loginUser.memberPlanType;
    if (planType !== "month" && planType !== "year" && planType !== "lifetime") {
      return null;
    }
    if (planType === "lifetime") {
      return planType;
    }
    const expiresAt = loginUser.memberExpireTime ? new Date(loginUser.memberExpireTime).getTime() : 0;
    return expiresAt > Date.now() ? planType : null;
  }, [loginUser]);

  const monthPlan = orderedPlans.find((item) => item.planType === "month");
  const yearPlan = orderedPlans.find((item) => item.planType === "year");
  const lifetimePlan = orderedPlans.find((item) => item.planType === "lifetime");
  const useUsdSchema = isEn || currency === "USD";
  const schemaCurrency = useUsdSchema ? "USD" : "CNY";
  const offerPrice = (plan: MemberPriceConfigPlan | undefined, fallbackUsd: number, fallbackCny: number) => {
    const raw = useUsdSchema ? (plan?.usdPrice ?? fallbackUsd) : (plan?.cashPrice ?? fallbackCny);
    return Number(raw).toFixed(2);
  };

  useDocumentMeta(
    isEn
      ? "Pricing — 30-Day, 1-Year & Lifetime Passes ($9 / $39 / $79) | OwnAI"
      : "会员定价 — 月费、年费与永久买断方案｜OwnAI",
    isEn
      ? "One-time passes with no auto-renewal ($9 30-Day, $39 1-Year, $79 Lifetime). Unlock 1,200+ frontend UI prompts, React/Tailwind/Shader source bundles, and OwnAI Design MCP for Codex, Antigravity, Claude & Cursor."
      : "一次性开通不自动续费（¥29 月费 / ¥128 年费 / ¥298 永久），解锁全站 1,200+ 前端 UI 提示词、源码包及适配 Codex、Antigravity、Claude 与 Cursor 的 OwnAI Design MCP。",
    {
      canonical: "https://ownai.icu/pricing",
      image: "https://ownai.icu/images/luminous-dark-membership-crystal.png",
      ogLocale: isEn ? "en_US" : "zh_CN",
      robots: "index, follow",
      structuredData: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebPage",
            "@id": "https://ownai.icu/pricing",
            url: "https://ownai.icu/pricing",
            name: isEn ? "OwnAI Membership Pricing" : "OwnAI 会员定价",
            inLanguage: isEn ? "en-US" : "zh-CN",
            isPartOf: { "@id": "https://ownai.icu/#website" },
          },
          {
            "@type": "Product",
            "@id": "https://ownai.icu/pricing#membership",
            name: isEn ? "OwnAI All-Access Membership Pass" : "OwnAI 全站通行会员",
            description: isEn
              ? "One-time access pass for 1,200+ frontend UI prompts, React/Tailwind/Shader source code bundles, and OwnAI Design MCP."
              : "一次性买断或按周期开通的 OwnAI 全站 UI 提示词、源码包与 MCP 设计插件访问权限。",
            image: "https://ownai.icu/images/luminous-dark-membership-crystal.png",
            brand: {
              "@type": "Brand",
              name: "OwnAI",
            },
            offers: [
              {
                "@type": "Offer",
                name: isEn ? "30-Day Pass" : "月费会员（30天）",
                price: offerPrice(monthPlan, 9, 29),
                priceCurrency: schemaCurrency,
                availability: "https://schema.org/InStock",
                url: "https://ownai.icu/pricing",
                seller: { "@id": "https://ownai.icu/#organization" },
              },
              {
                "@type": "Offer",
                name: isEn ? "1-Year Pass" : "年费会员（365天）",
                price: offerPrice(yearPlan, 39, 128),
                priceCurrency: schemaCurrency,
                availability: "https://schema.org/InStock",
                url: "https://ownai.icu/pricing",
                seller: { "@id": "https://ownai.icu/#organization" },
              },
              {
                "@type": "Offer",
                name: isEn ? "Lifetime Access" : "永久会员（终身买断）",
                price: offerPrice(lifetimePlan, 79, 298),
                priceCurrency: schemaCurrency,
                availability: "https://schema.org/InStock",
                url: "https://ownai.icu/pricing",
                seller: { "@id": "https://ownai.icu/#organization" },
              },
            ],
          },
        ],
      },
    },
  );

  const GUEST_EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

  const handlePurchase = async (planType: MemberPriceConfigPlan["planType"], guestEmailInput?: string) => {
    if (paymentInFlight.current) return;
    const authToken = getPersistedAuthToken();
    const isGuestUsd = !authToken && currency === "USD";
    const normalizedGuestEmail = (guestEmailInput ?? guestEmail).trim().toLowerCase();

    if (!authToken && !isGuestUsd) {
      const redirectTo = memberReturnPath
        ? `/pricing?returnTo=${encodeURIComponent(memberReturnPath)}`
        : "/pricing";
      navigate(isEn ? "/en/auth/login" : "/auth/login", { state: { redirectTo } });
      return;
    }

    if (isGuestUsd && !GUEST_EMAIL_PATTERN.test(normalizedGuestEmail)) {
      setGuestEmailError(isEn ? "Please enter a valid email address." : "请输入有效的邮箱地址。");
      return;
    }

    const channel = currency === "USD" ? "creem" : "alipay";
    const checkoutWindow = channel === "alipay" ? openAlipayCheckoutWindow() : null;
    if (channel === "alipay" && !checkoutWindow) {
      setError(isEn ? "Popup blocked by browser. Please allow popups and try again." : "支付窗口被浏览器拦截，请允许本站打开新窗口后重试");
      return;
    }

    setError("");
    setGuestEmailError("");
    paymentInFlight.current = true;
    setCreatingPlanType(planType);
    const requestKey = isGuestUsd
      ? `ownai:creem:guest:${planType}:${normalizedGuestEmail}`
      : `ownai:${channel}:checkout:${planType}`;
    try {
      let requestId = sessionStorage.getItem(requestKey) ?? createPaymentRequestId();
      sessionStorage.setItem(requestKey, requestId);
      const executeCheckout = (reqId: string) =>
        isGuestUsd
          ? createCreemGuestPayment(planType, normalizedGuestEmail, reqId, locale)
          : createMemberPayment(planType, reqId, channel, locale);

      let checkout: Awaited<ReturnType<typeof createMemberPayment>>;
      try {
        checkout = await executeCheckout(requestId);
      } catch (paymentError) {
        const message = paymentError instanceof Error ? paymentError.message : "";
        if (!/payment request has (?:already finished|expired)/i.test(message)) {
          throw paymentError;
        }
        requestId = createPaymentRequestId();
        sessionStorage.setItem(requestKey, requestId);
        checkout = await executeCheckout(requestId);
      }
      sessionStorage.setItem(`ownai:alipay:order:${checkout.orderNo}`, requestKey);

      if (channel === "creem") {
        if (!checkout.checkoutUrl) {
          throw new Error(isEn ? "Missing checkout redirect URL" : "未获取到收银台链接");
        }
        window.location.assign(checkout.checkoutUrl);
        return;
      }

      if (checkoutWindow && checkout.paymentFormHtml) {
        submitAlipayPaymentForm(checkout.paymentFormHtml, checkoutWindow.name);
      }
    } catch (paymentError) {
      checkoutWindow?.window.close();
      const message = paymentError instanceof Error ? paymentError.message : "";
      if (/unfinished membership order exists/i.test(message)) {
        const orderNo = message.match(/MEM\d+/)?.[0];
        setError(
          isEn
            ? `An unfinished order${orderNo ? ` (${orderNo})` : ""} exists. Please complete or cancel it from Profile → Orders first.`
            : `当前存在待支付订单${orderNo ? ` ${orderNo}` : ""}，请先在我的社区的订单页继续支付或取消`,
        );
      } else {
        setError(message || (isEn ? "Unable to start checkout. Please try again shortly." : "创建支付订单失败，请稍后重试"));
      }
    } finally {
      paymentInFlight.current = false;
      setCreatingPlanType(null);
    }
  };

  const handlePurchaseIntent = (planType: MemberPriceConfigPlan["planType"]) => {
    if (!getPersistedAuthToken() && currency !== "USD") {
      const redirectTo = memberReturnPath
        ? `/pricing?returnTo=${encodeURIComponent(memberReturnPath)}`
        : "/pricing";
      navigate(isEn ? "/en/auth/login" : "/auth/login", { state: { redirectTo } });
      return;
    }
    setPurchaseRulesAccepted(false);
    setGuestEmailError("");
    setPendingPurchaseType(planType);
  };

  const isGuestUsdModal = !getPersistedAuthToken() && currency === "USD";
  const isGuestEmailValid = GUEST_EMAIL_PATTERN.test(guestEmail.trim());

  return (
    <div className="pricing-page page-shell relative min-h-screen text-[var(--hero-ink)]">
      <Navbar />
      <main className="relative z-10 px-4 pb-14 pt-12 sm:px-6 lg:px-8">
        <motion.section className="mx-auto w-full max-w-[1180px]" initial="hidden" animate="visible" variants={staggerContainer}>
          <motion.div variants={revealVariants} className="mx-auto max-w-[760px] text-center">
            <h1 className="font-display text-[clamp(1.9rem,3.6vw,3.1rem)] font-semibold leading-tight">
              {isEn ? "Unlock All OwnAI Pro Design Assets" : "开通 OwnAI 会员，全站资产无限畅享"}
            </h1>
            <p className="mx-auto mt-4 max-w-[640px] text-[14px] leading-7 text-[var(--hero-muted)]">
              {isEn
                ? "Instant access to 1,200+ production-ready frontend UI components, interactive GLSL shaders, VibeCoding prompts, downloadable source archives, and official MCP integration."
                : "解锁全站商业级高阶组件源码、Shader 动态背景、VibeCoding 实战提示词与专属设计插件，告别重复造轮子。"}
            </p>

            <div className="mt-6 inline-flex items-center gap-1 rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 shadow-sm" role="group" aria-label={isEn ? "Payment currency" : "选择支付币种"}>
              <button
                type="button"
                onClick={() => {
                  setCurrencyManuallySet(true);
                  setCurrency("USD");
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors",
                  currency === "USD"
                    ? "bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                    : "text-[var(--hero-muted)] hover:text-[var(--hero-ink)]",
                )}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>USD $ · Card / Apple Pay</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrencyManuallySet(true);
                  setCurrency("CNY");
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors",
                  currency === "CNY"
                    ? "bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                    : "text-[var(--hero-muted)] hover:text-[var(--hero-ink)]",
                )}
              >
                <span>CNY ¥ · {isEn ? "Alipay" : "支付宝"}</span>
              </button>
            </div>
          </motion.div>

          {error ? <p role="alert" className="mx-auto mt-6 max-w-[720px] text-center text-[14px] text-red-500">{error}</p> : null}
          {loading ? <div className="mt-14 flex justify-center"><LoaderCircle className="h-5 w-5 animate-spin text-[var(--hero-muted)]" /></div> : null}
          {!loading ? (
            <motion.div variants={revealVariants} className="mx-auto mt-10 grid w-full gap-5 md:grid-cols-3">
              {orderedPlans.map((plan) => (
                <PricingCard
                  key={plan.id}
                  plan={plan}
                  locale={locale}
                  currency={currency}
                  activePlanType={activePlanType}
                  creatingPlanType={creatingPlanType}
                  onPurchase={handlePurchaseIntent}
                />
              ))}
            </motion.div>
          ) : null}
          <p className="mx-auto mt-6 max-w-[780px] text-center text-[12px] leading-6 text-[var(--hero-muted)]">
            {isEn ? (
              <>
                All passes are one-time payments with no automatic renewal. Please review our{" "}
                <Link className="font-medium text-[var(--hero-ink)] underline underline-offset-4" to="/legal/consumer">
                  Pricing & Refund Policy
                </Link>{" "}
                and{" "}
                <Link className="font-medium text-[var(--hero-ink)] underline underline-offset-4" to="/legal/terms">
                  Terms of Service
                </Link>
                {" "}before checkout. Need help? Contact{" "}
                <a className="font-medium text-[var(--hero-ink)] underline underline-offset-4" href={`mailto:${contactContent.email}`}>
                  {contactContent.email}
                </a>
                .
              </>
            ) : (
              <>
                所有会员方案均为一次性支付，不自动续费。支付前请阅读
                <Link className="mx-1 font-medium text-[var(--hero-ink)] underline underline-offset-4" to="/legal/consumer">《会员服务与退款规则》</Link>
                和
                <Link className="ml-1 font-medium text-[var(--hero-ink)] underline underline-offset-4" to="/legal/terms">《用户协议》</Link>。
              </>
            )}
          </p>
        </motion.section>
      </main>
      <Footer />

      <DialogPrimitive.Root
        open={pendingPurchaseType !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingPurchaseType(null);
            setPurchaseRulesAccepted(false);
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-[3px]" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[100] w-[calc(100%-32px)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-[16px] border border-white/10 bg-[#171717] p-5 text-white shadow-[0_24px_70px_rgba(0,0,0,0.48)] focus:outline-none">
            <DialogPrimitive.Title className="text-[16px] font-semibold">
              {isGuestUsdModal
                ? isEn
                  ? "Instant Checkout — No Signup Needed"
                  : "免注册快捷支付"
                : isEn
                  ? "Confirm Membership Terms"
                  : "确认购买规则"}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[13px] leading-6 text-white/62">
              {isGuestUsdModal
                ? isEn
                  ? "Enter your email to receive your receipt and unlock OwnAI Pro right after payment."
                  : "填写邮箱即可直接前往国际银行卡 / Apple Pay 收银台，付款后自动开通会员。"
                : isEn
                  ? "This is a one-time digital membership purchase with no automatic renewal."
                  : "本次购买为会员服务，一次性支付且不自动续费。"}
            </DialogPrimitive.Description>

            {isGuestUsdModal ? (
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="guest-checkout-email" className="text-[12px] font-medium text-white/85">
                    {isEn ? "Email address" : "收据与登录邮箱"}
                  </label>
                  <Link
                    to={isEn ? "/en/auth/login" : "/auth/login"}
                    state={{
                      redirectTo: memberReturnPath
                        ? `${isEn ? "/en/pricing" : "/pricing"}?returnTo=${encodeURIComponent(memberReturnPath)}`
                        : isEn
                          ? "/en/pricing"
                          : "/pricing",
                    }}
                    className="text-[11px] text-white/60 underline underline-offset-4 hover:text-white"
                  >
                    {isEn ? "Already have an account? Sign in" : "已有账号？去登录"}
                  </Link>
                </div>
                <input
                  id="guest-checkout-email"
                  type="email"
                  autoComplete="email"
                  value={guestEmail}
                  onChange={(event) => {
                    setGuestEmail(event.target.value);
                    if (guestEmailError) setGuestEmailError("");
                  }}
                  placeholder="you@company.com"
                  className="h-10 w-full rounded-[9px] border border-white/14 bg-white/[0.05] px-3 text-[13px] text-white placeholder:text-white/35 focus:border-white/45 focus:outline-none"
                />
                {guestEmailError ? (
                  <p className="text-[11px] text-rose-400">{guestEmailError}</p>
                ) : (
                  <p className="text-[11px] leading-4 text-white/48">
                    {isEn
                      ? "We'll automatically provision & sign you into your Pro account after checkout."
                      : "付款完成后自动创建并登录 Pro 账号；如该邮箱已注册则直接充入原账号。"}
                  </p>
                )}
              </div>
            ) : null}

            <ul className="mt-4 list-disc space-y-2 pl-5 text-[13px] leading-6 text-white/62">
              {isEn ? (
                <>
                  <li>Access activates immediately upon payment confirmation, which constitutes instant delivery of digital goods.</li>
                  <li>As a digital resource platform, orders are generally non-refundable once activated; accidental purchases may be reviewed case-by-case within 30 minutes via {contactContent.email}, and duplicate/error charges are always refunded in full.</li>
                  <li>USD transactions are securely processed by Creem (supporting cards, Apple Pay & Google Pay).</li>
                </>
              ) : (
                <>
                  <li>支付成功并到账后会员权限立即开通，权限开通即视为数字化商品已完成即时交付。</li>
                  <li>本站为即时交付型数字资源平台，开通后一般情况下不支持退款；刚购买即后悔或误购可于付款后 30 分钟内发邮件申请个案评估，重复付款或系统异常扣费核实后全额退回。</li>
                  <li>核准退款将原路退回对应支付渠道；发票可凭订单号联系官方邮箱申请。</li>
                </>
              )}
            </ul>
            <Link className="mt-3 inline-block text-[12px] font-medium text-white underline underline-offset-4" to="/legal/consumer" target="_blank">
              {isEn ? "Read full Pricing & Refund Policy" : "查看完整会员服务与退款规则"}
            </Link>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-white/10 bg-white/[0.045] px-3 py-3">
              <input className="mt-1 h-4 w-4 accent-white" type="checkbox" checked={purchaseRulesAccepted} onChange={(event) => setPurchaseRulesAccepted(event.target.checked)} />
              <span className="text-[12px] leading-5 text-white/78">
                {isEn
                  ? "I agree to the Terms & Refund Policy and acknowledge that digital membership access begins immediately upon payment and is generally non-refundable"
                  : "我已阅读并同意用户协议及退款规则，知晓本站数字资源付款开通后一般不支持退款"}
              </span>
            </label>
            <div className="mt-4 flex justify-end gap-2.5">
              <DialogPrimitive.Close className="inline-flex h-9 items-center justify-center rounded-[8px] border border-white/12 px-4 text-[13px] font-medium text-white/72 hover:bg-white/8">
                {isEn ? "Cancel" : "取消"}
              </DialogPrimitive.Close>
              <button
                type="button"
                disabled={!purchaseRulesAccepted || !pendingPurchaseType || (isGuestUsdModal && !isGuestEmailValid)}
                onClick={() => {
                  const planType = pendingPurchaseType;
                  if (!planType) return;
                  if (isGuestUsdModal && !isGuestEmailValid) {
                    setGuestEmailError(isEn ? "Please enter a valid email address." : "请输入有效的邮箱地址。");
                    return;
                  }
                  const capturedEmail = guestEmail.trim();
                  setPendingPurchaseType(null);
                  setPurchaseRulesAccepted(false);
                  void handlePurchase(planType, capturedEmail);
                }}
                className="inline-flex h-9 items-center justify-center rounded-[8px] bg-white px-4 text-[13px] font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isGuestUsdModal
                  ? isEn
                    ? "Continue to Card / Apple Pay"
                    : "前往国际卡 / Apple Pay 支付"
                  : isEn
                    ? "Agree & Continue to Checkout"
                    : "同意并前往支付"}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <DialogPrimitive.Root open={supportOpen} onOpenChange={setSupportOpen}>
        <DialogPrimitive.Trigger asChild>
          <button
            type="button"
            aria-label={isEn ? "Contact Support" : "联系客服"}
            title={isEn ? "Contact Support" : "联系客服"}
            className="fixed bottom-6 right-5 z-[60] inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white text-black shadow-[0_12px_30px_rgba(0,0,0,0.28)] transition-[transform,background-color,color] hover:scale-[1.04] hover:bg-[#202124] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 sm:bottom-8 sm:right-8"
          >
            <MessageCircle className="h-5 w-5" />
          </button>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-[3px]" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[100] w-[calc(100%-32px)] max-w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-[16px] border border-white/10 bg-[#171717] p-6 text-white shadow-[0_24px_70px_rgba(0,0,0,0.48)] focus:outline-none">
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                aria-label={isEn ? "Close support dialog" : "关闭客服窗口"}
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/8 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </DialogPrimitive.Close>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black">
              <Mail className="h-5 w-5" />
            </div>
            <DialogPrimitive.Title className="mt-5 text-[20px] font-semibold">
              {isEn ? "Contact OwnAI Support" : "联系站长与客服"}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-[13px] leading-6 text-white/58">
              {isEn
                ? "Questions about billing, membership access, refunds, or joining the member community? Reach out anytime."
                : "遇到支付问题、申请售后发票，或加微信进入核心会员专属交流群。"}
            </DialogPrimitive.Description>

            <div className="mt-5 flex items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-white/[0.045] px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] text-white/45">{isEn ? "Support Email" : "官方邮箱"}</p>
                <p className="mt-1 truncate text-[14px] font-medium text-white">{contactContent.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyEmail()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] bg-white px-3 text-[12px] font-semibold text-black transition-colors hover:bg-white/88"
              >
                {emailCopied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {emailCopied ? (isEn ? "Copied" : "已复制") : (isEn ? "Copy" : "复制")}
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-white/[0.045] px-4 py-3">
              <div>
                <p className="text-[11px] text-white/45">{isEn ? "Official WeChat (China)" : "微信号"}</p>
                <p className="mt-1 text-[14px] font-medium text-white">{contactContent.wechat}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyWechat()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-white/16 px-3 text-[12px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                {wechatCopied ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {wechatCopied ? (isEn ? "Copied" : "已复制") : (isEn ? "Copy" : "复制")}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Copy,
  FileText,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { usePreferredLocale, type AppLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

function ToolIcon({ name, className = "h-4 w-4" }: { name: "Cursor" | "Claude" | "Antigravity" | "Codex"; className?: string }) {
  if (name === "Cursor") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M20.632 5.679 11.026.134a1 1 0 0 0-.998 0L.419 5.679A.84.84 0 0 0 0 6.405V17.59c0 .3.16.577.42.727l9.607 5.547a1 1 0 0 0 .998 0l9.608-5.547a.84.84 0 0 0 .42-.727V6.406a.84.84 0 0 0-.42-.726zm-.603 1.176-9.275 16.064c-.063.108-.228.064-.228-.061v-10.52a.59.59 0 0 0-.295-.51l-9.11-5.26c-.107-.061-.063-.227.062-.227h18.55c.264 0 .428.286.296.514"
          clipRule="evenodd"
        />
      </svg>
    );
  }
  if (name === "Claude") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="#d97757" aria-hidden="true">
        <path d="m4.715 15.956 4.717-2.648.079-.23-.079-.128h-.23l-.79-.048-2.696-.073-2.337-.097-2.265-.122-.57-.121-.535-.705.055-.352.48-.322.686.061 1.517.104 2.277.157 1.652.098 2.446.255h.389l.055-.158-.134-.098-.103-.097-2.356-1.596-2.55-1.688-1.335-.972-.723-.492-.364-.46-.158-1.009.656-.722.88.06.225.061.892.686 1.906 1.476 2.49 1.833.364.304.146-.104.018-.072-.164-.274-1.354-2.446-1.445-2.49-.643-1.032-.17-.619a3 3 0 0 1-.104-.728L6.287.133 6.7 0l.996.134.419.364.619 1.415L9.736 4.14l1.554 3.03.455.898.243.832.091.255h.158V9.01l.127-1.706.237-2.095.231-2.695.079-.76.376-.91.747-.492.583.28.48.685-.067.444-.285 1.851-.56 2.903-.363 1.942h.212l.243-.243.984-1.305 1.65-2.064.73-.82.85-.904.546-.431h1.032l.759 1.129-.34 1.166-1.062 1.347-.88 1.142-1.264 1.7-.789 1.36.073.11.188-.02 2.854-.606 1.542-.28 1.84-.315.831.388.091.395-.328.807-1.967.486-2.307.461-3.436.814-.043.03.049.061 1.548.146.662.036h1.62l3.018.225.79.522.473.638-.079.485-1.214.62-1.64-.389-3.824-.91-1.312-.329h-.182v.11l1.093 1.068 2.004 1.81 2.507 2.33.127.578-.321.455-.34-.049-2.204-1.657-.85-.747-1.925-1.62h-.127v.17l.443.649 2.344 3.521.12 1.08-.17.353-.606.212-.668-.12-1.372-1.925-1.415-2.168-1.141-1.943-.14.08-.674 7.254-.316.37-.728.28-.607-.461-.322-.747.322-1.476.388-1.924.316-1.53.285-1.9.17-.632-.012-.042-.14.018-1.432 1.967-2.18 2.945-1.724 1.845-.413.164-.716-.37.066-.662.401-.589L8.17 17.57l1.44-1.882.928-1.086-.006-.158h-.055L4.138 18.56l-1.13.146-.485-.456.06-.746.231-.243 1.907-1.312z" />
      </svg>
    );
  }
  if (name === "Antigravity") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.751 22.607c1.34 1.005 3.35.335 1.508-1.508C17.73 15.74 18.904 1 12.037 1S6.342 15.74.815 21.1c-2.01 2.009.167 2.511 1.507 1.506 5.192-3.517 4.857-9.714 9.715-9.714s4.522 6.197 9.714 9.715Z" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8.085 0.459c.964-.396 2.012-.54 3.047-.416 1.333.153 2.521.72 3.564 1.7.013.013.032.023.049.028a.4.4 0 0 0 .057 0c1.356-.35 2.79-.22 4.062.367l.062.029.155.076c1.33.674 2.368 1.812 2.917 3.199.279.68.417 1.388.42 2.126.02.55-.04 1.099-.179 1.631a.4.4 0 0 0 .04.154c.792.81 1.317 1.773 1.577 2.893.386 1.9-.009 3.613-1.183 5.138l-.181.222a5.84 5.84 0 0 1-2.935 1.85.4.4 0 0 0-.108.102c-.255.735-.511 1.364-.987 1.992-1.2 1.583-2.963 2.461-4.948 2.451-1.583-.008-2.985-.587-4.21-1.736a.4.4 0 0 0-.14-.033c-.517.167-1.04.191-1.605.184a7.3 7.3 0 0 1-2.593-.621 6.6 6.6 0 0 1-2.147-1.78 8 8 0 0 1-.552-1.105 8.6 8.6 0 0 1-.493-1.281c-.267-1.003-.273-2.058-.019-3.064a.4.4 0 0 0-.036-.139A5.9 5.9 0 0 1 .35 12.507C.156 12 .043 11.462.016 10.918a5.9 5.9 0 0 1 .188-2.133C.653 7.302 1.513 6.138 2.781 5.294c.283-.188.551-.335.801-.44.287-.119.574-.219.862-.303a.4.4 0 0 0 .086-.088C4.75 3.678 5.125 2.945 5.636 2.31A7.1 7.1 0 0 1 8.085.459ZM12.728 14.546a.72.72 0 0 0-.57.264.72.72 0 0 0 .57.847h4.848a.72.72 0 0 0 .897-.848.72.72 0 0 0-.897-.263h-4.848ZM7.282 8.307a.72.72 0 0 0-1.475.841L7.504 12.114 5.816 14.961a.72.72 0 0 0 1.46.865L9.214 12.553a.72.72 0 0 0 .007-.853L7.282 8.307Z"
        fill="url(#dc-codex-mcp-home)"
      />
      <defs>
        <linearGradient id="dc-codex-mcp-home" x1="12" y1="0" x2="12" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7A9DFF" />
          <stop offset="1" stopColor="#3941FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}

interface DemoScenario {
  id: string;
  tag: string;
  prompt: string;
  toolName: string;
  responseFile: string;
  responseSnippet: string;
  badge: string;
}

const DEMO_SCENARIOS: Record<AppLocale, DemoScenario[]> = {
  "zh-CN": [
    {
      id: "saas-dark",
      tag: "深色 SaaS 落地页",
      prompt: "帮我找一套极简深色风格的 SaaS 落地页视觉参考，返回可直接喂给模型的 DESIGN.md 设计规范。",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Monochrome Dark SaaS Landing

![Visual Reference](https://ownai.icu/covers/saas-monochrome.webp)
- Target Surface: Responsive Web (1440px desktop + 390px mobile)
- Motion Reference Video: https://ownai.icu/demos/saas-60fps.mp4

## Color Palette & Surface Tokens
- background: #0A0A0B   surface: #131316
- border: rgba(255, 255, 255, 0.09) (1px hairline)
- textPrimary: #F4F4F5   textSecondary: #A1A1AA

## Typography & Motion Curves
- Display 48px SemiBold (-0.03em) · Body 15px Regular (1.6)
- Reveal: cubic-bezier(0.22, 1, 0.36, 1) 240ms
- Press: spring(stiffness: 420, damping: 28, activeScale: 0.97)

## Guardrails (Anti-Patterns)
- 严格遵循参考图的克制黑白灰、留白比例与 1px 细边框质感
- 严禁擅自添加高饱和荧光渐变、霓虹发光边框或装饰性小圆点`,
      badge: "get_visual_reference_spec · DESIGN.md",
    },
    {
      id: "pricing-light",
      tag: "定价页与卡片层级",
      prompt: "我要做一张克制浅色系的 SaaS 定价页，帮我提取排版层级、阴影材质与交互手感的 DESIGN.md 规范。",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Minimal Light Pricing Architecture

![Visual Reference](https://ownai.icu/covers/pricing-minimal-light.webp)
- Target Surface: Responsive Web (3-column pricing grid)
- Visual Direction: 高对比单色排版、轻量分层投影、无冗余营销噪音

## Color Palette & Surface Tokens
- background: #FAFAFA   surface: #FFFFFF
- border: rgba(9, 9, 11, 0.08)   accentBtn: #111113 / #FFFFFF
- elevation: 0 20px 44px -18px rgba(15, 23, 42, 0.16)

## Typography & Layout Rhythm
- Price Metric: 44px Bold tabular-nums (-0.03em)
- Card Radius: 18px · Padding: 28px · Grid Gap: 20px
- Segmented Toggle: spring(stiffness: 400, damping: 30)

## Guardrails (Anti-Patterns)
- 推荐档位仅通过描边对比与主按钮强调，不使用彩虹渐变按钮
- 保证 390px 移动端单列堆叠不裁切、按钮对比度 >= 7:1`,
      badge: "Surface & Typography Tokens",
    },
    {
      id: "mobile-app",
      tag: "移动端 App 规范",
      prompt: "帮我挑一套 iOS 极简风移动端 App 视觉参考，返回 390px 布局节奏、安全区与触觉弹簧 DESIGN.md 规范。",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Editorial iOS Minimal App

![Visual Reference](https://ownai.icu/covers/ios-editorial-app.webp)
- Target Surface: Mobile App (390px viewport · iOS Safe Area)
- Motion Reference Video: https://ownai.icu/demos/ios-tab-60fps.mp4

## Color Palette & Surface Tokens
- canvas: #0B0B0D   sheet: rgba(20, 20, 24, 0.86)
- backdrop: blur(20px) saturate(160%)
- hairline: 1px solid rgba(255, 255, 255, 0.10)

## Layout & Haptic Motion Curves
- Gutter: 16px · Card Radius: 20px (continuous corner)
- Sheet Detent: spring(stiffness: 380, damping: 28, mass: 0.85)
- Tab Press: scale 0.96 -> 1.0 (150ms cubic-bezier(0.2, 0, 0, 1))

## Guardrails (Anti-Patterns)
- 底部导航预留 env(safe-area-inset-bottom)，避免与手势条重叠
- 严禁堆砌浮夸光晕或低对比度灰底浅字`,
      badge: "Mobile 390px · Motion Spec",
    },
  ],
  "en-US": [
    {
      id: "saas-dark",
      tag: "Dark SaaS Landing",
      prompt: "Find a minimal dark SaaS landing page visual reference and return a compact DESIGN.md spec I can feed directly to my coding agent.",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Monochrome Dark SaaS Landing

![Visual Reference](https://ownai.icu/covers/saas-monochrome.webp)
- Target Surface: Responsive Web (1440px desktop + 390px mobile)
- Motion Reference Video: https://ownai.icu/demos/saas-60fps.mp4

## Color Palette & Surface Tokens
- background: #0A0A0B   surface: #131316
- border: rgba(255, 255, 255, 0.09) (1px hairline)
- textPrimary: #F4F4F5   textSecondary: #A1A1AA

## Typography & Motion Curves
- Display 48px SemiBold (-0.03em) · Body 15px Regular (1.6)
- Reveal: cubic-bezier(0.22, 1, 0.36, 1) 240ms
- Press: spring(stiffness: 420, damping: 28, activeScale: 0.97)

## Guardrails (Anti-Patterns)
- Preserve exact monochrome restraint, whitespace ratio, and 1px hairline borders
- Never inject neon purple gradients, glowing borders, or decorative pulsing dots`,
      badge: "get_visual_reference_spec · DESIGN.md",
    },
    {
      id: "pricing-light",
      tag: "Minimal Pricing UI",
      prompt: "Extract a restrained light-mode SaaS pricing DESIGN.md spec covering typography hierarchy, layered shadows, and toggle motion.",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Minimal Light Pricing Architecture

![Visual Reference](https://ownai.icu/covers/pricing-minimal-light.webp)
- Target Surface: Responsive Web (3-column pricing grid)
- Visual Direction: High-contrast monochrome type, quiet elevation, zero marketing clutter

## Color Palette & Surface Tokens
- background: #FAFAFA   surface: #FFFFFF
- border: rgba(9, 9, 11, 0.08)   accentBtn: #111113 / #FFFFFF
- elevation: 0 20px 44px -18px rgba(15, 23, 42, 0.16)

## Typography & Layout Rhythm
- Price Metric: 44px Bold tabular-nums (-0.03em)
- Card Radius: 18px · Padding: 28px · Grid Gap: 20px
- Segmented Toggle: spring(stiffness: 400, damping: 30)

## Guardrails (Anti-Patterns)
- Highlight the featured tier with crisp border contrast and one solid CTA, never rainbow gradients
- Maintain clean single-column 390px stacking with >= 7:1 button text contrast`,
      badge: "Surface & Typography Tokens",
    },
    {
      id: "mobile-app",
      tag: "Mobile iOS Spec",
      prompt: "Pick an editorial iOS mobile app visual reference and return its 390px layout rhythm, safe-area rules, and spring physics as DESIGN.md.",
      toolName: "get_visual_reference_spec",
      responseFile: "DESIGN.md",
      responseSnippet: `# DESIGN.md — Editorial iOS Minimal App

![Visual Reference](https://ownai.icu/covers/ios-editorial-app.webp)
- Target Surface: Mobile App (390px viewport · iOS Safe Area)
- Motion Reference Video: https://ownai.icu/demos/ios-tab-60fps.mp4

## Color Palette & Surface Tokens
- canvas: #0B0B0D   sheet: rgba(20, 20, 24, 0.86)
- backdrop: blur(20px) saturate(160%)
- hairline: 1px solid rgba(255, 255, 255, 0.10)

## Layout & Haptic Motion Curves
- Gutter: 16px · Card Radius: 20px (continuous corner)
- Sheet Detent: spring(stiffness: 380, damping: 28, mass: 0.85)
- Tab Press: scale 0.96 -> 1.0 (150ms cubic-bezier(0.2, 0, 0, 1))

## Guardrails (Anti-Patterns)
- Reserve env(safe-area-inset-bottom) on bottom bars to avoid home-indicator overlap
- Avoid heavy glow halos or low-contrast gray-on-gray controls`,
      badge: "Mobile 390px · Motion Spec",
    },
  ],
};

const SUPPORTED_TOOLS = [
  { name: "Cursor" as const, label: "Cursor" },
  { name: "Claude" as const, label: "Claude" },
  { name: "Codex" as const, label: "Codex" },
  { name: "Antigravity" as const, label: "Antigravity" },
];

export function HomeMcpSection() {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const navigate = useNavigate();
  const sectionRef = useRef<HTMLElement>(null);
  const [isInView, setIsInView] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeTool, setActiveTool] = useState<"Cursor" | "Claude" | "Codex" | "Antigravity">("Cursor");
  const [scenarioIndex, setScenarioIndex] = useState(0);

  const [typedPrompt, setTypedPrompt] = useState("");
  const [showToolCall, setShowToolCall] = useState(false);
  const [typedSnippet, setTypedSnippet] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const installCmd = "npx -y @ownaii/mcp-bridge";
  const scenarios = DEMO_SCENARIOS[locale];
  const scenario = scenarios[scenarioIndex % scenarios.length];

  const handleCopy = () => {
    navigator.clipboard.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGoProfile = () => {
    navigate("/profile?tab=mcp");
  };

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isInView) {
      return;
    }

    let cancelled = false;
    let delayTimeout: ReturnType<typeof setTimeout> | undefined;
    let snippetTimer: ReturnType<typeof setInterval> | undefined;

    setTypedPrompt("");
    setShowToolCall(false);
    setTypedSnippet("");
    setIsTyping(true);

    const fullPrompt = scenario.prompt;
    const fullSnippet = scenario.responseSnippet;

    let pIndex = 0;
    const promptTimer = setInterval(() => {
      if (cancelled) return;
      pIndex += 2;
      setTypedPrompt(fullPrompt.slice(0, pIndex));
      if (pIndex >= fullPrompt.length) {
        clearInterval(promptTimer);

        delayTimeout = setTimeout(() => {
          if (cancelled) return;
          setShowToolCall(true);

          let sIndex = 0;
          snippetTimer = setInterval(() => {
            if (cancelled) return;
            sIndex += 6;
            setTypedSnippet(fullSnippet.slice(0, sIndex));
            if (sIndex >= fullSnippet.length) {
              if (snippetTimer) clearInterval(snippetTimer);
              setIsTyping(false);
            }
          }, 16);
        }, 220);
      }
    }, 28);

    return () => {
      cancelled = true;
      clearInterval(promptTimer);
      if (delayTimeout) clearTimeout(delayTimeout);
      if (snippetTimer) clearInterval(snippetTimer);
    };
  }, [isInView, scenarioIndex, locale]);

  const handleReplay = () => {
    setScenarioIndex((prev) => (prev + 1) % scenarios.length);
  };

  return (
    <section
      ref={sectionRef}
      className="border-t border-[var(--hero-border)] bg-[var(--hero-bg)] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20 text-[var(--hero-ink)]"
    >
      <div className="mx-auto max-w-[1120px]">
        <div className="mx-auto max-w-[760px] text-center pb-10 border-b border-[var(--hero-border)]">
          <h2 className="text-[28px] font-semibold tracking-[-0.045em] sm:text-[38px] text-[var(--hero-ink)]">
            {isEn ? "Direct IDE Connection · Visual Specs on Demand" : "本地 IDE 直连 · 视觉规范呼之即来"}
          </h2>

          <p className="mx-auto mt-3 max-w-[660px] text-[14px] leading-7 text-[var(--hero-muted)]">
            {isEn
              ? "Tired of AI shipping generic, template-looking layouts? Query 1,200+ curated visual references right inside your IDE and pull compact DESIGN.md specs that keep every interface crisp."
              : "还在忍受 AI 写出的页面满是千篇一律的“AI 味”？在 IDE 中用一句自然语言检索 1,200+ 精选视觉参考，直接返回精炼 DESIGN.md 设计规范，让模型顺着真实审美锚点输出高完成度界面。"}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleGoProfile}
              className="inline-flex h-9 items-center gap-2 rounded-[9px] bg-[var(--hero-ink)] px-4 text-[12px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hero-ink)]/20"
            >
              <span>{isEn ? "Set Up MCP Assistant" : "配置 MCP 助手"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 items-center gap-2 rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3 text-[12px] font-mono text-[var(--hero-muted)] transition-colors hover:bg-[var(--hero-ink)]/[0.04] hover:text-[var(--hero-ink)] focus-visible:outline-none"
            >
              <Terminal className="h-3 w-3" />
              <span>{installCmd}</span>
              {copied ? (
                <Check className="h-3 w-3 text-emerald-500" />
              ) : (
                <Copy className="h-3 w-3 opacity-60" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2 text-[12px] text-[var(--hero-muted)]">
            <span className="font-medium">{isEn ? "Works with" : "支持"}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SUPPORTED_TOOLS.map((tool, toolIdx) => {
              const isSelected = activeTool === tool.name;
              return (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => {
                    setActiveTool(tool.name);
                    setScenarioIndex(toolIdx % scenarios.length);
                  }}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-medium transition-all duration-180",
                    isSelected
                      ? "border border-[var(--hero-ink)]/20 bg-[var(--hero-surface)] text-[var(--hero-ink)] shadow-xs"
                      : "border border-[var(--hero-border)] bg-[var(--hero-bg)] text-[var(--hero-muted)] hover:border-[var(--hero-ink)]/20 hover:text-[var(--hero-ink)]",
                  )}
                >
                  <ToolIcon name={tool.name} className="h-3.5 w-3.5 shrink-0" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-[20px] sm:rounded-[24px] border border-[var(--hero-border)] bg-[var(--hero-surface)] shadow-[0_26px_70px_-20px_rgba(0,0,0,0.55)]">
          <div className="relative flex h-11 items-center justify-between border-b border-[var(--hero-border)] bg-[var(--hero-bg)]/80 px-4 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]" />
            </div>

            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="flex h-6 w-[180px] sm:w-[240px] items-center justify-center rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3 text-[11px] font-mono shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <span className="tracking-wide text-[var(--hero-ink)]/70 text-[11px]">ownai.icu</span>
              </div>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--hero-muted)]">
              <div className="hidden sm:flex items-center gap-1.5">
                <ToolIcon name={activeTool} className="h-3.5 w-3.5 opacity-80" />
                <span className="text-[10px] font-medium text-[var(--hero-muted)]">{activeTool}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-[var(--hero-border)] bg-[var(--hero-surface)]/50 px-4 py-2">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[11px] text-[var(--hero-muted)] mr-1 hidden sm:inline">
                {isEn ? "Examples:" : "用例示范:"}
              </span>
              {scenarios.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScenarioIndex(idx)}
                  className={cn(
                    "whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                    scenarioIndex === idx
                      ? "bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                      : "text-[var(--hero-muted)] hover:text-[var(--hero-ink)] hover:bg-[var(--hero-ink)]/[0.04]",
                  )}
                >
                  {item.tag}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleReplay}
              title={isEn ? "Switch example" : "重新播放或切换用例"}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[var(--hero-muted)] hover:text-[var(--hero-ink)] hover:bg-[var(--hero-ink)]/[0.04]"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">{isEn ? "Next Demo" : "切换演示"}</span>
            </button>
          </div>

          <div className="p-5 sm:p-7 font-mono text-[12px] leading-relaxed space-y-4 bg-[var(--hero-surface)]/30">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--hero-border)] bg-[var(--hero-bg)] text-[var(--hero-ink)] shadow-xs">
                <ToolIcon name={activeTool} className="h-3.5 w-3.5" />
              </div>
              <div className="flex-1 rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-bg)] p-3.5 sm:p-4 text-[var(--hero-ink)] shadow-xs">
                <div className="flex items-center justify-between text-[11px] text-[var(--hero-muted)] mb-1.5 font-sans">
                  <span className="font-semibold">{activeTool} Composer User</span>
                  <span className="text-[10px]">Natural Language Query</span>
                </div>
                <p className="text-[13px] leading-relaxed">
                  {typedPrompt}
                  {isTyping && !showToolCall ? (
                    <span className="inline-block w-2 h-3.5 ml-0.5 bg-[var(--hero-ink)] animate-pulse align-middle" />
                  ) : null}
                </p>
              </div>
            </div>

            {showToolCall && (
              <div className="flex items-start gap-3 animate-in fade-in duration-300">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--hero-border)] bg-[var(--hero-surface)] p-1 shadow-xs overflow-hidden">
                  <img
                    src="/images/ownai-logo.webp"
                    alt="OwnAI"
                    className="h-full w-full object-contain"
                    draggable={false}
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-bg)] p-3.5 sm:p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2 text-[11px] border-b border-[var(--hero-border)] pb-2 text-[var(--hero-muted)]">
                      <div className="flex items-center gap-1.5 font-medium text-[var(--hero-ink)]">
                        <FileText className="h-3.5 w-3.5 text-[var(--hero-muted)]" />
                        <span>{scenario.responseFile}</span>
                        <span className="text-[10px] font-normal text-[var(--hero-muted)]">
                          · {scenario.toolName}()
                        </span>
                      </div>
                      <span className="text-[10px] rounded bg-[var(--hero-surface)] border border-[var(--hero-border)] px-1.5 py-0.5 text-[var(--hero-muted)]">
                        {scenario.badge}
                      </span>
                    </div>

                    <pre className="overflow-x-auto text-[11px] leading-5 font-mono py-1 text-[var(--hero-ink)]/90">
                      <code>{typedSnippet}</code>
                      {isTyping ? (
                        <span className="inline-block w-2 h-3.5 ml-0.5 bg-[var(--hero-ink)] animate-pulse align-middle" />
                      ) : null}
                    </pre>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[var(--hero-border)] text-[11px] text-[var(--hero-muted)]">
                      <span>
                        {isEn
                          ? "✓ Visual anchor, palette/type/motion tokens & anti-pattern guardrails ready"
                          : "✓ 已返回视觉参考图、色板/字体/动效 Tokens 与防跑偏约束"}
                      </span>
                      <span className="font-sans font-medium text-[var(--hero-ink)]">
                        {isEn ? "Ready for your coding agent to implement" : "模型可直接按规范生成同风格界面"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-4">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--hero-ink)]">
              <Sparkles className="h-4 w-4 text-[var(--hero-muted)]" />
              <span>{isEn ? "Zero Generic AI Slop" : "彻底告别廉价“AI 味”"}</span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--hero-muted)]">
              {isEn
                ? "Anchor your coding agent to 1,200+ curated visual references and 60fps demos before it writes a single line of UI."
                : "直连 1,200+ 精选视觉参考图与 60fps 演示锚点，让大模型先对齐真实设计标准再写代码，不再产出模板感界面。"}
            </p>
          </div>

          <div className="rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-4">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--hero-ink)]">
              <FileText className="h-4 w-4 text-[var(--hero-muted)]" />
              <span>{isEn ? "Compact DESIGN.md Specs" : "精炼 DESIGN.md 规范直出"}</span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--hero-muted)]">
              {isEn
                ? "Two-stage lightweight retrieval delivers exact color, typography, spacing, and 1px hairline tokens without bloating context."
                : "两阶段轻量召回，直接提炼色板、字体比例、留白节奏与 1px 材质层级，不灌冗长代码、省 Token 且更贴合业务。"}
            </p>
          </div>

          <div className="rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-4">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--hero-ink)]">
              <ShieldCheck className="h-4 w-4 text-[var(--hero-muted)]" />
              <span>{isEn ? "Built-In Motion & Guardrails" : "内置动效与防跑偏约束"}</span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--hero-muted)]">
              {isEn
                ? "Ships with tuned spring physics, easing curves, and strict anti-pattern rules banning unsolicited neon glow and badge clutter."
                : "携带物理弹簧与贝塞尔曲线参数，并写明禁止乱加荧光渐变、冗余胶囊等反模式规则，确保产出克制耐看。"}
            </p>
          </div>

          <div className="rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-4">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[var(--hero-ink)]">
              <Layers className="h-4 w-4 text-[var(--hero-muted)]" />
              <span>{isEn ? "Framework & IDE Agnostic" : "跨框架跨 IDE 即插即用"}</span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--hero-muted)]">
              {isEn
                ? "One visual specification works across React, Vue, vanilla HTML, or SwiftUI — summonable in Cursor, Claude, Codex, and Antigravity."
                : "一套视觉规范通吃 React、Vue、原生 HTML 或移动端；在 Cursor、Claude、Codex、Antigravity 一句话即召回。"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

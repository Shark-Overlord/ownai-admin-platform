import { useState } from "react";
import { Icon } from "@iconify/react";
import { ArrowRight, Check, MousePointer2 } from "lucide-react";
import { OwnAIDesignInlineTrial } from "@/components/ownai-design/OwnAIDesignInlineTrial";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";

const demoVideo =
  "https://bead-master-1316504135.cos.ap-guangzhou.myqcloud.com/video_background_source/1/pRbkiu98-8%E6%9C%8822%E6%97%A5%20(2)(1).mp4";
const demoVideoPoster =
  "https://bead-master-1316504135.cos.ap-guangzhou.myqcloud.com/video_background_cover/1/2091163718929403906-cover.jpg";

const supportedEditors = ["Codex", "Antigravity", "Claude", "Cursor", "Gemini", "Lovable"] as const;

const DESIGN_PAGE_COPY = {
  "zh-CN": {
    featureEyebrow: "核心功能",
    featureTitle: "把喜欢的网页界面变成可执行的开发说明",
    featureSubtitle: "从选择组件到生成提示词，保留设计层级和关键视觉信息，减少在 Codex、Antigravity、Claude 等 AI 编程工具中反复描述界面的时间。",
    featureItems: [
      "识别网页组件的结构层级与视觉边界",
      "提取颜色、排版、间距和响应式布局信息",
      "记录悬停、点击等关键交互线索",
      "整理成可直接交给 Codex、Antigravity、Claude 的 UI 复刻提示词",
    ],
    audienceEyebrow: "适用人群",
    audienceTitle: "面向设计与开发工作流",
    audienceItems: ["产品设计师", "前端开发者", "独立开发者", "Vibe Coding 创作者"],
    stepsEyebrow: "使用步骤",
    usageSteps: [
      ["安装插件", "将 OwnAI Design 安装到 Chrome 浏览器。"],
      ["选择界面", "打开目标网页并选择需要参考的页面或组件。"],
      ["复制信息", "提取结构、样式与交互信息并生成提示词。"],
      ["交给编程工具", "粘贴到 Codex、Antigravity、Claude 或 Cursor 中继续开发。"],
    ] as const,
    faqEyebrow: "常见问题",
    faqTitle: "关于 OwnAI Design",
    faqItems: [
      ["OwnAI Design 会复制网站源码吗？", "插件整理可见界面的结构、样式和交互线索，用于生成复刻提示词，不会替代对目标网站版权和使用条款的判断。"],
      ["支持哪些 AI 编程工具？", "生成的提示词原生适配 Codex、Google Antigravity、Claude Code、Cursor、Gemini、Lovable 等主流 AI 编程工具与 IDE。"],
      ["没有前端基础可以使用吗？", "可以。插件会把网页信息整理成更适合 AI 编程工具理解的描述，有前端经验时仍能进一步调整生成结果。"],
    ] as const,
    banner: "OwnAI Design 早期体验 · 一次购买，持续更新",
    badgeLead: "为 VIBE CODING 而生",
    badgeChrome: "支持安装至谷歌浏览器",
    heroTitle: "一键复制任意网站中你喜欢的UI设计",
    heroDesc: "一款让 Vibe Coding 更快的浏览器扩展。将鼠标悬停在任意元素上，复制它，并直接交给 Codex、Antigravity、Claude、Cursor 等编程工具。",
    ctaPrimary: "立即获取",
    ctaTrial: "试用一下",
    footerLabel: "Paste into your AI Coding Agent",
    backHome: "返回主站",
    contactUs: "联系我们",
  },
  "en-US": {
    featureEyebrow: "Core Features",
    featureTitle: "Turn any inspiring webpage into agent-ready specs",
    featureSubtitle: "Capture component structure, visual hierarchy, and layout details directly into prompts built for Codex, Antigravity, Claude Code, and Cursor.",
    featureItems: [
      "Detect component hierarchy and visual boundaries",
      "Extract color tokens, typography, spacing & responsive grids",
      "Capture hover states and key interaction cues",
      "Format structured prompts ready for Codex, Antigravity & Claude",
    ],
    audienceEyebrow: "Built For",
    audienceTitle: "Modern Design-to-Code Workflows",
    audienceItems: ["Product Designers", "Frontend Engineers", "Indie Makers", "Vibe Coding Builders"],
    stepsEyebrow: "How It Works",
    usageSteps: [
      ["Install Extension", "Add OwnAI Design to Google Chrome in seconds."],
      ["Pick Any Element", "Hover and select a section or component on any live website."],
      ["Extract Prompt", "Capture layout structure, CSS/Tailwind tokens, and interactions."],
      ["Send to Your Agent", "Paste directly into Codex, Antigravity, Claude Code, or Cursor to build."],
    ] as const,
    faqEyebrow: "FAQ",
    faqTitle: "About OwnAI Design",
    faqItems: [
      ["Does OwnAI Design steal proprietary source code?", "No. It inspects visible layout, styling tokens, and interaction cues to generate clean engineering prompts — you remain responsible for respecting target site terms."],
      ["Which AI coding tools are supported?", "Prompts and MCP specs are tuned for OpenAI Codex, Google Antigravity, Claude Code, Cursor, Gemini, and Lovable."],
      ["Do I need deep frontend expertise?", "Not required. OwnAI Design translates visual UI details into precise terminology your AI coding agent understands immediately."],
    ] as const,
    banner: "OwnAI Design Early Access · One-time pass, continuous updates",
    badgeLead: "BUILT FOR VIBE CODING",
    badgeChrome: "Chrome Extension & MCP",
    heroTitle: "Copy any website UI straight into your AI coding agent",
    heroDesc: "Hover any element on the web, extract its layout, design tokens, and interactions, and send structured prompts directly to Codex, Antigravity, Claude, and Cursor.",
    ctaPrimary: "Get Access",
    ctaTrial: "Try Live Demo",
    footerLabel: "Paste into your AI Coding Agent",
    backHome: "Back to Home",
    contactUs: "Contact Support",
  },
} as const;

export function OwnAIDesignPage() {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const copy = DESIGN_PAGE_COPY[locale];
  const [trialActive, setTrialActive] = useState(false);
  useDocumentMeta(
    isEn
      ? "OwnAI Design — Webpage-to-Prompt Extension & MCP for Codex, Antigravity & Claude"
      : "OwnAI Design｜复制网页 UI 并生成 Codex / Antigravity / Claude 提示词",
    isEn
      ? "Browser extension & MCP tool for Codex, Google Antigravity, Claude Code, and Cursor. Extract webpage component structure, Tailwind tokens, and interactions into ready-to-run prompts."
      : "OwnAI Design 浏览器插件与 MCP 工具，一键提取网页组件结构、Tailwind 样式与交互线索，生成适配 Codex、Antigravity、Claude 与 Cursor 的复刻提示词。",
    {
      canonical: "https://ownai.icu/ownai-design",
      image: "https://ownai.icu/images/luminous-dark-hero-ribbons.png",
      ogLocale: isEn ? "en_US" : "zh_CN",
      robots: "index, follow",
      structuredData: {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "OwnAI Design",
        applicationCategory: "DeveloperApplication",
        applicationSubCategory: "BrowserExtension",
        operatingSystem: "Chrome",
        url: "https://ownai.icu/ownai-design",
        inLanguage: isEn ? "en-US" : "zh-CN",
        description: isEn
          ? "Extract webpage UI structure, typography, color tokens, and interaction states into prompts & MCP workflows for Codex, Antigravity, Claude, and Cursor."
          : "复制网页组件结构、样式与交互信息，并生成适用于 Codex、Antigravity、Claude 与 Cursor 的 UI 复刻提示词。",
        offers: {
          "@type": "AggregateOffer",
          lowPrice: isEn ? "9.00" : "29.00",
          highPrice: isEn ? "79.00" : "298.00",
          priceCurrency: isEn ? "USD" : "CNY",
          offerCount: 3,
          url: "https://ownai.icu/pricing",
          availability: "https://schema.org/InStock",
        },
      },
    },
  );

  return (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-white selection:text-black">
      <div className="relative flex h-8 items-center justify-center overflow-hidden border-b border-white/20 bg-[linear-gradient(100deg,#7047eb_0%,#4d5ff0_38%,#2479e8_70%,#169ed8_100%)] px-10 text-center text-[11px] font-semibold tracking-[0.02em] text-white shadow-[0_8px_30px_-14px_rgba(70,105,240,0.95)] sm:text-[12px]">
        <span className="relative z-10">{copy.banner}</span>
        <span
          className="absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(90deg,transparent_8%,rgba(255,255,255,0.18)_50%,transparent_92%)]"
          aria-hidden="true"
        />
      </div>

      <main className="px-2 pb-3 pt-2 sm:px-3 sm:pb-4">
        <section className="relative min-h-[calc(100vh-48px)] overflow-hidden rounded-[24px] border border-white/10 bg-[#080808] sm:rounded-[30px]">
          <img
            src={demoVideoPoster}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full scale-[1.04] object-cover opacity-35 blur-[2px]"
          />
          <div
            className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,3,8,0.96)_0%,rgba(8,7,16,0.64)_35%,rgba(32,15,54,0.36)_72%,rgba(5,5,7,0.74)_100%)]"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.08)_56%,rgba(0,0,0,0.9)_100%)]"
            aria-hidden="true"
          />

          <div className="relative z-10 mx-auto flex min-h-[calc(100vh-48px)] max-w-[1440px] flex-col px-4 pb-4 pt-5 sm:px-8 sm:pb-6 sm:pt-7 lg:px-12">
            <header data-ownai-trial-selectable data-ownai-trial-name="Brand navigation" className="flex items-center justify-between gap-4">
              <a
                href="/"
                className="inline-flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                aria-label={copy.backHome}
              >
                <img
                  src="/images/ownai-logo.webp"
                  alt="OwnAI"
                  className="h-8 w-auto object-contain sm:h-9"
                  draggable={false}
                  decoding="async"
                />
                <span className="home-ownai-wordmark text-[23px] leading-none text-white sm:text-[26px]">ownai design</span>
              </a>

            </header>

            <div data-ownai-trial-selectable data-ownai-trial-name="Product hero" className="mx-auto flex w-full max-w-[980px] flex-col items-center pb-10 pt-4 text-center sm:pb-16 sm:pt-2">
              <p className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-semibold tracking-[0.12em] text-white/72 sm:text-[12px]">
                <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.badgeLead}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 tracking-[0.08em]">
                  <Icon icon="logos:chrome" className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {copy.badgeChrome}
                </span>
              </p>
              <h1 className="mt-5 text-balance text-[34px] font-black uppercase leading-[0.98] tracking-[-0.055em] sm:text-[50px] lg:text-[64px]">
                {copy.heroTitle}
              </h1>
              <p className="mt-5 max-w-[720px] text-pretty text-[14px] leading-6 text-white/72 sm:text-[16px] sm:leading-7">
                {copy.heroDesc}
              </p>
              <div data-ownai-trial-selectable data-ownai-trial-name="Hero actions" className="relative z-20 mt-6 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="/pricing"
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[14px] font-semibold text-[#111111] shadow-[0_16px_48px_-20px_rgba(255,255,255,0.72)] transition-transform hover:scale-[1.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/55"
                  style={{ color: "#111111" }}
                >
                  {copy.ctaPrimary}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setTrialActive(true)}
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-[#5ea5ff]/60 bg-[linear-gradient(110deg,#1f5fb8_0%,#2d7bd0_100%)] px-6 text-[14px] font-semibold text-white shadow-[0_16px_42px_-20px_rgba(45,123,208,0.95),inset_0_1px_0_rgba(255,255,255,0.18)] transition-[transform,background-color,border-color] hover:scale-[1.025] hover:border-[#8dc2ff] hover:bg-[#317fd4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8dc2ff]/55"
                >
                  {copy.ctaTrial}
                  <MousePointer2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div data-ownai-trial-selectable data-ownai-trial-name="Product demo" className="-mt-8 scroll-mt-4 sm:-mt-12">
              <div className="mx-auto w-full max-w-[1120px] overflow-hidden rounded-[20px] border border-white/16 bg-[#111111] shadow-[0_-24px_90px_-38px_rgba(92,67,255,0.82)]">
                <div className="relative aspect-video bg-black">
                  <video
                    src={demoVideo}
                    poster={demoVideoPoster}
                    aria-label="OwnAI Design Demo Video"
                    controls
                    muted
                    playsInline
                    preload="none"
                    className="h-full w-full bg-black object-contain"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] border-b border-white/10 px-5 py-12 sm:px-0 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/42">{copy.featureEyebrow}</p>
              <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.04em] sm:text-[36px]">{copy.featureTitle}</h2>
              <p className="mt-4 max-w-[460px] text-[14px] leading-7 text-white/58">{copy.featureSubtitle}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {copy.featureItems.map((item) => <li key={item} className="flex min-h-20 items-start gap-3 rounded-[12px] border border-white/10 bg-white/[0.035] p-4 text-[13px] leading-6 text-white/76"><Check className="mt-1 h-4 w-4 shrink-0 text-[#72a8ff]" />{item}</li>)}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] border-b border-white/10 px-5 py-12 sm:px-0 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/42">{copy.audienceEyebrow}</p>
              <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.04em] sm:text-[34px]">{copy.audienceTitle}</h2>
              <div className="mt-5 flex flex-wrap gap-2">{copy.audienceItems.map((item) => <span key={item} className="rounded-[8px] border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] text-white/72">{item}</span>)}</div>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/42">{copy.stepsEyebrow}</p>
              <ol className="mt-4 divide-y divide-white/10 border-y border-white/10">{copy.usageSteps.map(([title, description], index) => <li key={title} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-4"><span className="text-[11px] font-semibold text-white/36">0{index + 1}</span><div><h3 className="text-[14px] font-semibold text-white">{title}</h3><p className="mt-1 text-[12px] leading-6 text-white/54">{description}</p></div></li>)}</ol>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] border-b border-white/10 px-5 py-12 sm:px-0 sm:py-16">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/42">{copy.faqEyebrow}</p>
          <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.04em] sm:text-[34px]">{copy.faqTitle}</h2>
          <div className="mt-7 divide-y divide-white/10 border-y border-white/10">{copy.faqItems.map(([question, answer]) => <details key={question} className="group py-5"><summary className="cursor-pointer list-none pr-8 text-[14px] font-semibold text-white marker:content-none">{question}</summary><p className="mt-3 max-w-[820px] text-[13px] leading-7 text-white/58">{answer}</p></details>)}</div>
        </section>

        <section data-ownai-trial-selectable data-ownai-trial-name="Editor support footer" className="mx-auto flex max-w-[1120px] flex-col items-center justify-between gap-5 px-5 py-8 text-center sm:flex-row sm:px-0 sm:text-left">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.15em] text-white/38">{copy.footerLabel}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[14px] font-semibold text-white/76 sm:justify-start">
              {supportedEditors.map((editor) => (
                <span key={editor}>{editor}</span>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-5 text-[12px] text-white/42">
            <a href="/" className="transition-colors hover:text-white">{copy.backHome}</a>
            <a href="/contact" className="transition-colors hover:text-white">{copy.contactUs}</a>
            <span>© 2026 OwnAI</span>
          </div>
        </section>
      </main>
      <OwnAIDesignInlineTrial
        active={trialActive}
        onActiveChange={setTrialActive}
      />
    </div>
  );
}

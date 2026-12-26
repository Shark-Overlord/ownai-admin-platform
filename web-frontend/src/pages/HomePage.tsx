import { useEffect, useState } from "react";
import { Footer } from "@/components/home/Footer";
import { Hero } from "@/components/home/Hero";
import { HomeLandingSections } from "@/components/home/HomeLandingSections";
import { Navbar } from "@/components/home/Navbar";
import { Reveal } from "@/components/home/Reveal";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";
import {
  DEFAULT_HOME_CONTENT,
  getHomeContent,
  type HomeContentVO,
} from "@/lib/home-content";

export function HomePage() {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  useDocumentMeta(
    isEn
      ? "OwnAI | 1,200+ Frontend Visual References, Source Code & Shaders for Codex, Antigravity & Claude"
      : "OwnAI｜1,200+ 前端设计提示词、UI 源码与 Shader · 适配 Codex / Antigravity / Claude",
    isEn
      ? "1,200+ curated frontend visual references, DESIGN.md specs, runnable React & Tailwind source bundles, interactive GLSL shaders, and MCP tools built for Claude Code, Codex, Cursor, and Antigravity."
      : "OwnAI 为设计师和开发者提供 1,200+ 前端页面、组件、GLSL Shader 与交互提示词，含真实效果封面与源码，深度适配 Codex、Antigravity、Claude 与 Cursor。",
    {
      canonical: isEn ? "https://ownai.icu/en" : "https://ownai.icu/",
      image: "https://ownai.icu/images/design-everything-dark-bg.png",
      ogLocale: isEn ? "en_US" : "zh_CN",
      robots: "index, follow",
      structuredData: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebSite",
            "@id": "https://ownai.icu/#website",
            url: "https://ownai.icu/",
            name: "OwnAI",
            inLanguage: isEn ? "en-US" : "zh-CN",
            publisher: { "@id": "https://ownai.icu/#organization" },
          },
          {
            "@type": "Organization",
            "@id": "https://ownai.icu/#organization",
            name: "OwnAI",
            url: "https://ownai.icu/",
            logo: "https://ownai.icu/images/ownai-logo.png",
            email: "xh1092968780@gmail.com",
            contactPoint: {
              "@type": "ContactPoint",
              email: "xh1092968780@gmail.com",
              contactType: "customer support",
              availableLanguage: ["English", "Chinese"],
            },
          },
        ],
      },
    },
  );
  const [content, setContent] = useState<HomeContentVO>(DEFAULT_HOME_CONTENT);

  useEffect(() => {
    const controller = new AbortController();

    void getHomeContent(controller.signal)
      .then(setContent)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        if (import.meta.env.DEV) {
          console.debug("Home content API is unavailable; using local fallback", error);
        }
      });

    return () => controller.abort();
  }, []);

  return (
    <div className="site-aurora-surface page-surface min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <div className="home-hero-surface hero-surface relative overflow-hidden text-[var(--hero-ink)]">
        <Navbar />
        <main className="relative z-10">
          <Hero content={content.hero} />
        </main>
      </div>

      <main className="relative z-10">
        <HomeLandingSections content={content} />
      </main>

      <Reveal>
        <Footer />
      </Reveal>
    </div>
  );
}

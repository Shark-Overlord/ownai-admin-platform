import { Link } from "react-router-dom";
import { contactContent, legalFooterContent } from "@/data/contact";
import { usePreferredLocale } from "@/lib/locale";

export function Footer() {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";

  return (
    <footer
      id="about"
      className="home-footer bg-[var(--hero-bg)] px-4 pb-10 pt-14 text-[var(--hero-ink)] sm:px-6 sm:pb-12 sm:pt-16 lg:px-8"
    >
      <div className="mx-auto flex max-w-[1120px] flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <img src="/images/ownai-logo.webp" alt="" className="h-7 w-7 object-contain" />
            <span className="text-[14px] font-semibold tracking-[-0.02em]">OwnAI</span>
          </div>
          <p className="max-w-[380px] text-[12px] leading-5 text-[var(--hero-muted)]">
            {isEn
              ? "Curated production-ready frontend UI prompts, GLSL shaders, downloadable source bundles, and MCP design tools."
              : "精选前端与图像提示词资产，帮助创作者更快建立自己的参考库。"}
          </p>
          <p className="text-[12px] text-[var(--hero-muted)]">
            Support:{" "}
            <a className="underline underline-offset-2 hover:text-[var(--hero-ink)]" href={`mailto:${contactContent.email}`}>
              {contactContent.email}
            </a>
          </p>
        </div>

        <div className="space-y-4 sm:max-w-[620px] sm:text-right">
          <nav aria-label={isEn ? "Footer links" : "页脚导航"} className="flex flex-wrap gap-x-5 gap-y-3 text-[12px] text-[var(--hero-muted)] sm:justify-end">
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/topics">{isEn ? "Prompt Topics" : "专题词库"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/topics/codex-ui-prompts">Codex</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/topics/antigravity-ui-prompts">Antigravity</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/topics/claude-code-ui-prompts">Claude</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/ownai-design">OwnAI Design</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/pricing">{isEn ? "Pricing" : "会员定价"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/contact">{isEn ? "Contact" : "联系我们"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/legal/privacy">{isEn ? "Privacy Policy" : "隐私政策"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/legal/terms">{isEn ? "Terms of Service" : "用户协议"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/legal/service-rules">{isEn ? "Acceptable Use" : "服务规则"}</Link>
            <Link className="transition-colors hover:text-[var(--hero-ink)]" to="/legal/consumer">{isEn ? "Refund Policy" : "会员与退款规则"}</Link>
          </nav>
          <div className="text-[11px] leading-5 text-[var(--hero-muted)]">
            <span className="mr-3">{legalFooterContent.operatorName[locale]}</span>
            <a
              className="inline-block transition-colors hover:text-[var(--hero-ink)]"
              href={legalFooterContent.icpUrl}
              target="_blank"
              rel="noreferrer"
            >
              {legalFooterContent.icpNumber[locale]}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

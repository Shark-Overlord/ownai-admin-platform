import { Link } from "react-router-dom";
import { ArrowRight, Check, X } from "lucide-react";
import { usePreferredLocale } from "@/lib/locale";
import { useTheme } from "@/lib/theme";

export function VisualReferenceComparison() {
  const { locale } = usePreferredLocale();
  const { theme } = useTheme();
  const isEn = locale === "en-US";
  const isDark = theme === "dark";

  const activeTokenLine = isDark
    ? "surface: #131316 · border: white/9% · ease: cubic-bezier(0.22, 1, 0.36, 1)"
    : "surface: #FFFFFF · border: black/8% · ease: cubic-bezier(0.22, 1, 0.36, 1)";

  return (
    <section className="border-t border-[var(--hero-border)] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <div className="mx-auto max-w-[1120px]">
        <div className="max-w-[680px]">
          <h2 className="text-[28px] font-semibold tracking-[-0.04em] sm:text-[38px]">
            {isEn
              ? "Models write code fast. Visual references define taste."
              : "大模型写代码已经很快，真正拉开差距的是视觉参考"}
          </h2>
          <p className="mt-3 text-[14px] leading-7 text-[var(--hero-muted)]">
            {isEn
              ? "Feed Claude Code, Codex, or Cursor one curated visual reference plus a compact DESIGN.md — skip repetitive prompt tweaks and ship restrained interfaces on the first pass."
              : "与其反复用文字描述“高级感”，不如直接给 Claude / Codex / Cursor 喂入 1 张高审美视觉参考图 + 精炼 DESIGN.md，一次出图就对齐配色、留白与交互质感。"}
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {/* Before: Plain text prompt — shows realistic AI slop flaws (redundant badges, bloated radius, muddy contrast) without introducing neon into our page */}
          <div className="flex flex-col justify-between rounded-[16px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between border-b border-[var(--hero-border)] pb-3.5">
                <span className="text-[13px] font-medium text-[var(--hero-muted)]">
                  {isEn ? "Without Visual Reference" : "无视觉参考 · 纯文字硬写 Prompt"}
                </span>
                <span className="text-[12px] text-[var(--hero-muted)]">
                  {isEn ? "Generic AI Output" : "典型 AI 模板感"}
                </span>
              </div>

              <div className="mt-5 rounded-[12px] border border-dashed border-[var(--hero-border)] bg-[var(--hero-bg)] p-4">
                <p className="font-mono text-[11.5px] text-[var(--hero-muted)]">
                  {isEn
                    ? 'Prompt: "Build a modern SaaS analytics card with nice metrics"'
                    : 'Prompt：“帮我做一个好看的现代科技感 SaaS 数据面板”'}
                </p>
                <div className="mt-3.5 rounded-[20px] border-2 border-[var(--hero-border)] bg-[var(--hero-surface)] p-3.5 opacity-80">
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-[var(--hero-muted)]">
                    <span className="rounded-full border border-[var(--hero-border)] px-2 py-0.5">
                      {isEn ? "✨ AI Powered" : "✨ AI 驱动"}
                    </span>
                    <span className="rounded-full border border-[var(--hero-border)] px-2 py-0.5">
                      {isEn ? "New v2.0" : "全新升级"}
                    </span>
                    <span className="rounded-full border border-[var(--hero-border)] px-2 py-0.5">
                      {isEn ? "Built for Teams" : "企业首选"}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[15px] font-bold text-[var(--hero-muted)]">
                    {isEn ? "Welcome to Your Amazing Dashboard!" : "欢迎来到您的智能数据工作台！"}
                  </p>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px] text-[var(--hero-muted)]">
                    <div className="rounded-2xl border border-[var(--hero-border)] py-2">12,345</div>
                    <div className="rounded-2xl border border-[var(--hero-border)] py-2">99.9%</div>
                    <div className="rounded-2xl border border-[var(--hero-border)] py-2">+240%</div>
                  </div>
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-[13px] leading-6 text-[var(--hero-muted)]">
                <li className="flex items-start gap-2">
                  <X className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--hero-muted)]" />
                  <span>
                    {isEn
                      ? "Packs filler badges, inconsistent radii, noisy gradients, and uncalibrated spacing"
                      : "堆砌无意义胶囊标语、圆角与边框粗细不统一、信息主次混乱"}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <X className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--hero-muted)]" />
                  <span>
                    {isEn
                      ? "Takes 8–15 back-and-forth rounds to correct hierarchy and motion feel"
                      : "需要反复 8–15 轮文字纠偏才能勉强改出克制的留白与交互手感"}
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* After: OwnAI Visual Reference + DESIGN.md — theme-aware tokens that match what is actually rendered */}
          <div className="flex flex-col justify-between rounded-[16px] border border-[var(--hero-ink)]/25 bg-[var(--hero-surface)] p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between border-b border-[var(--hero-border)] pb-3.5">
                <span className="text-[13px] font-semibold text-[var(--hero-ink)]">
                  {isEn ? "With OwnAI Visual Reference + DESIGN.md" : "使用 OwnAI 视觉参考 + DESIGN.md"}
                </span>
                <span className="font-mono text-[11.5px] text-[var(--hero-muted)]">
                  {isEn ? "1-Shot Taste Anchor" : "一次锚定审美"}
                </span>
              </div>

              <div className="mt-5 rounded-[12px] border border-[var(--hero-border)] bg-[var(--hero-bg)] p-4">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold tracking-[-0.02em] text-[var(--hero-ink)]">
                    {isEn ? "Active Workspace Overview" : "工作台核心指标"}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--hero-muted)]">
                    1px hairline · -0.03em
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  <div className="rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-2.5">
                    <p className="text-[11px] text-[var(--hero-muted)]">{isEn ? "Refs" : "视觉参考"}</p>
                    <p className="mt-1 font-mono text-[16px] font-semibold tabular-nums">1,100+</p>
                  </div>
                  <div className="rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-2.5">
                    <p className="text-[11px] text-[var(--hero-muted)]">{isEn ? "Motion" : "交互动效"}</p>
                    <p className="mt-1 font-mono text-[16px] font-semibold tabular-nums">60fps</p>
                  </div>
                  <div className="rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-2.5">
                    <p className="text-[11px] text-[var(--hero-muted)]">{isEn ? "Free Trial" : "免费体验"}</p>
                    <p className="mt-1 font-mono text-[16px] font-semibold tabular-nums">2x</p>
                  </div>
                </div>
                <div className="mt-3 rounded-[8px] border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3 py-2 font-mono text-[11px] leading-5 text-[var(--hero-muted)]">
                  {activeTokenLine}
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-[13px] leading-6 text-[var(--hero-ink)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--hero-ink)]" />
                  <span>
                    {isEn
                      ? "1-click Visual Reference + compact DESIGN.md ready for Claude / Codex / Cursor"
                      : "一键复制高清视觉参考与精炼 DESIGN.md，直接喂给 Claude / Codex / Cursor 生成界面"}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--hero-ink)]" />
                  <span>
                    {isEn
                      ? "Built-in strict anti-pattern rules + 2 free full exports for every new account"
                      : "内置严格反塑料感护栏，新注册账号立享 2 次免费完整规范导出体验"}
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--hero-border)] pt-4">
              <Link
                to="/frontend-prompts"
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[var(--hero-ink)] px-3.5 text-[12.5px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90"
              >
                <span>{isEn ? "Explore Visual References" : "探索视觉参考库"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/playground"
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-bg)] px-3.5 text-[12.5px] font-medium text-[var(--hero-ink)] transition-colors hover:border-[var(--hero-ink)]/35"
              >
                <span>{isEn ? "Try Live Playground" : "免登录体验调参台"}</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

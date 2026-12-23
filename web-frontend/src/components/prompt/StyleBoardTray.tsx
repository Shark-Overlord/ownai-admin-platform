import { useState } from "react";
import { useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, Copy, Layers, LoaderCircle, Trash2, X } from "lucide-react";
import { usePreferredLocale } from "@/lib/locale";
import {
  buildLocalFallbackStyleBoardMd,
  exportStyleBoardSpec,
  MAX_STYLE_BOARD_ITEMS,
  useStyleBoard,
  type VisualReferenceSpecVO,
} from "@/lib/style-board";
import { RequestError } from "@/lib/request";

interface StyleBoardTrayProps {
  onMessage?: (message: string) => void;
}

export function StyleBoardTray({ onMessage }: StyleBoardTrayProps) {
  const location = useLocation();
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const { items, removeItem, clear } = useStyleBoard();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [projectGoal, setProjectGoal] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportedSpec, setExportedSpec] = useState<VisualReferenceSpecVO | null>(null);
  const [copied, setCopied] = useState(false);

  const isVisualBrowsingRoute =
    location.pathname === "/" ||
    location.pathname === "/frontend-prompts" ||
    location.pathname.startsWith("/prompts/") ||
    location.pathname === "/topics" ||
    location.pathname.startsWith("/topics/") ||
    location.pathname === "/playground";

  if (items.length === 0 || !isVisualBrowsingRoute) {
    return null;
  }

  const handleGenerateAndCopy = async () => {
    setExporting(true);
    try {
      let markdown: string;
      try {
        const spec = await exportStyleBoardSpec(
          items.map((item) => item.id),
          locale,
          projectGoal,
        );
        setExportedSpec(spec);
        markdown = spec.designMd;
        if (spec.usedTrial) {
          onMessage?.(
            isEn
              ? `Style Board DESIGN.md copied (${spec.trialRemaining ?? 0} free full exports left)`
              : `已复制融合版 DESIGN.md（剩余 ${spec.trialRemaining ?? 0} 次免费完整体验）`,
          );
        } else {
          onMessage?.(
            isEn ? "Style Board DESIGN.md copied to clipboard" : "已复制多图风格板 DESIGN.md",
          );
        }
      } catch (error) {
        if (error instanceof RequestError && error.code === 42900) {
          onMessage?.(error.message);
          return;
        }
        markdown = buildLocalFallbackStyleBoardMd(items, locale, projectGoal);
        setExportedSpec({
          artworkId: items[0].id,
          title: items[0].title,
          device: "website",
          designMd: markdown,
          colorTokens: {},
          typography: "",
          layout: "",
          motionTokens: [],
          isFullAccess: true,
        });
        onMessage?.(
          isEn ? "Style Board DESIGN.md copied to clipboard" : "已复制多图风格板 DESIGN.md",
        );
      }
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onMessage?.(isEn ? "Copy failed, please try again" : "复制失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-4 left-1/2 z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2">
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--hero-border)] bg-[var(--hero-surface)]/95 px-3.5 py-2.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--hero-border)] bg-[var(--hero-bg)] text-[var(--hero-ink)]">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group relative h-8 w-11 shrink-0 overflow-hidden rounded-[6px] border border-[var(--hero-border)] bg-[var(--hero-bg)]"
                  title={isEn ? item.titleEn || item.title : item.title}
                >
                  <img
                    src={item.image}
                    alt={isEn ? item.titleEn || item.title : item.title}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="absolute inset-0 flex items-center justify-center bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    aria-label={isEn ? "Remove reference" : "移出风格板"}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <span className="hidden text-[12px] text-[var(--hero-muted)] sm:inline">
              {isEn
                ? `Style Board (${items.length}/${MAX_STYLE_BOARD_ITEMS})`
                : `风格板 (${items.length}/${MAX_STYLE_BOARD_ITEMS})`}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => clear()}
              className="inline-flex h-8 items-center justify-center rounded-[8px] px-2 text-[12px] text-[var(--hero-muted)] transition-colors hover:bg-[var(--hero-ink)]/[0.06] hover:text-[var(--hero-ink)]"
              aria-label={isEn ? "Clear board" : "清空"}
              title={isEn ? "Clear board" : "清空风格板"}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setExportedSpec(null);
                setDrawerOpen(true);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--hero-ink)] px-3 text-[12px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90"
            >
              <span>{isEn ? "Export DESIGN.md" : "合并导出 DESIGN.md"}</span>
            </button>
          </div>
        </div>
      </div>

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[81] flex max-h-[min(780px,calc(100dvh-32px))] w-[min(680px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[18px] border border-[var(--hero-border)] bg-[var(--hero-surface)] text-[var(--hero-ink)] shadow-[0_28px_80px_-20px_rgba(0,0,0,0.5)] focus:outline-none">
            <div className="flex items-center justify-between border-b border-[var(--hero-border)] px-5 py-4">
              <div>
                <DialogPrimitive.Title className="text-[16px] font-semibold tracking-[-0.02em]">
                  {isEn ? "Style Board · Unified DESIGN.md" : "多图风格板 · 合并导出 DESIGN.md"}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-0.5 text-[12px] text-[var(--hero-muted)]">
                  {isEn
                    ? "Reference #1 anchors the color palette & type scale; additional references contribute layout & motion cues."
                    : "默认以第 1 张参考作为主色板与字号锚点，其余参考贡献版式与动效细节，一键喂给 Claude / Codex / Cursor。"}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--hero-muted)] hover:bg-[var(--hero-ink)]/[0.06] hover:text-[var(--hero-ink)]">
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative overflow-hidden rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-bg)]"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden">
                      <img
                        src={item.image}
                        alt={isEn ? item.titleEn || item.title : item.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                      <span className="truncate text-[11px] font-medium">
                        #{idx + 1} {isEn ? item.titleEn || item.title : item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="shrink-0 text-[var(--hero-muted)] hover:text-[var(--hero-ink)]"
                        aria-label="Remove"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--hero-muted)]">
                  {isEn ? "Project goal (optional)" : "一句话说明你要做的页面（可选）"}
                </label>
                <input
                  type="text"
                  value={projectGoal}
                  onChange={(e) => setProjectGoal(e.target.value)}
                  maxLength={240}
                  placeholder={
                    isEn
                      ? "e.g. Minimal dark SaaS pricing & dashboard for an AI code tool"
                      : "例如：做一个极简黑白灰风格的 AI 开发工具官网首页与定价页"
                  }
                  className="mt-1.5 h-10 w-full rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-bg)] px-3 text-[13px] text-[var(--hero-ink)] placeholder:text-[var(--hero-muted)]/70 focus:border-[var(--hero-ink)]/40 focus:outline-none"
                />
              </div>

              {exportedSpec ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--hero-muted)]">
                    <span>{isEn ? "Generated DESIGN.md" : "已生成 DESIGN.md 预览"}</span>
                    <span>
                      {exportedSpec.usedTrial
                        ? isEn
                          ? `Free trial used · ${exportedSpec.trialRemaining ?? 0} left`
                          : `已使用免费体验 · 剩余 ${exportedSpec.trialRemaining ?? 0} 次`
                        : exportedSpec.isFullAccess
                          ? isEn
                            ? "Full visual reference spec"
                            : "完整视觉规范"
                          : isEn
                            ? "Preview only · Sign in for 2 free full exports"
                            : "精简预览 · 登录享 2 次免费完整导出"}
                    </span>
                  </div>
                  <pre className="mt-1.5 max-h-[240px] overflow-auto rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-bg)] p-3 font-mono text-[11.5px] leading-5 text-[var(--hero-ink)] whitespace-pre-wrap">
                    {exportedSpec.designMd}
                  </pre>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--hero-border)] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  clear();
                  setDrawerOpen(false);
                }}
                className="text-[12px] text-[var(--hero-muted)] hover:text-[var(--hero-ink)]"
              >
                {isEn ? "Clear all" : "清空全部"}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleGenerateAndCopy()}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[9px] bg-[var(--hero-ink)] px-4 text-[13px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {exporting ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>
                  {copied
                    ? isEn
                      ? "Copied DESIGN.md"
                      : "已复制 DESIGN.md"
                    : isEn
                      ? "Generate & Copy DESIGN.md"
                      : "生成并复制 DESIGN.md"}
                </span>
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Copy, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Navbar } from "@/components/home/Navbar";
import { Footer } from "@/components/home/Footer";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

type LabMode = "shader" | "spring" | "surface";

interface ShaderParams {
  tone: number; // 0 = cool obsidian, 50 = pure monochrome, 100 = warm paper charcoal
  speed: number; // 0.2 - 2.0
  grain: number; // 0 - 30
  contrast: number; // 0.6 - 1.5
}

interface SpringParams {
  stiffness: number;
  damping: number;
  radius: number;
  pressScale: number;
}

interface SurfaceParams {
  blur: number;
  borderAlpha: number;
  radius: number;
  elevation: number;
}

const DEFAULT_SHADER: ShaderParams = { tone: 32, speed: 0.75, grain: 10, contrast: 1.08 };
const DEFAULT_SPRING: SpringParams = { stiffness: 420, damping: 28, radius: 12, pressScale: 0.96 };
const DEFAULT_SURFACE: SurfaceParams = { blur: 14, borderAlpha: 12, radius: 16, elevation: 24 };

function MonochromeShaderCanvas({ params }: { params: ShaderParams }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const elapsed = ((now - start) / 1000) * params.speed;
      const w = canvas.width;
      const h = canvas.height;

      // Pure time-driven restrained monochrome atmosphere (strictly zero mouse-follow sway)
      const warmth = (params.tone - 50) / 50; // -1 cool slate -> +1 warm stone
      const baseR = Math.round(13 + warmth * 6);
      const baseG = Math.round(13 + warmth * 4);
      const baseB = Math.round(15 - warmth * 5);

      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fillRect(0, 0, w, h);

      const blobs = [
        {
          x: w * (0.28 + Math.sin(elapsed * 0.42) * 0.08),
          y: h * (0.34 + Math.cos(elapsed * 0.35) * 0.09),
          r: Math.max(w, h) * 0.56,
          alpha: 0.19 * params.contrast,
          delta: 74,
        },
        {
          x: w * (0.72 + Math.cos(elapsed * 0.31) * 0.07),
          y: h * (0.64 + Math.sin(elapsed * 0.39) * 0.08),
          r: Math.max(w, h) * 0.52,
          alpha: 0.15 * params.contrast,
          delta: 56,
        },
        {
          x: w * (0.5 + Math.sin(elapsed * 0.25 + 1.4) * 0.1),
          y: h * (0.48 + Math.cos(elapsed * 0.29 + 0.8) * 0.07),
          r: Math.max(w, h) * 0.38,
          alpha: 0.11 * params.contrast,
          delta: 96,
        },
      ];

      for (const blob of blobs) {
        const grad = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
        const cr = Math.min(245, Math.max(20, Math.round(baseR + blob.delta + warmth * 14)));
        const cg = Math.min(245, Math.max(20, Math.round(baseG + blob.delta + warmth * 8)));
        const cb = Math.min(245, Math.max(20, Math.round(baseB + blob.delta - warmth * 10)));
        grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.42, blob.alpha)})`);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      if (params.grain > 0) {
        const img = ctx.getImageData(0, 0, w, h);
        const data = img.data;
        const amp = params.grain * 0.85;
        let seed = (Math.floor(elapsed * 18) * 1664525 + 1013904223) >>> 0;
        for (let i = 0; i < data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const n = ((seed & 255) / 255 - 0.5) * amp;
          data[i] = Math.max(0, Math.min(255, data[i] + n));
          data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
          data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
        }
        ctx.putImageData(img, 0, 0);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [params]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={220}
      className="h-full w-full object-cover"
      aria-label="Monochrome flowing atmosphere shader preview"
    />
  );
}

function ControlSlider({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[var(--hero-muted)]">{label}</span>
        <span className="font-mono text-[12px] tabular-nums text-[var(--hero-ink)]">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--hero-border)] accent-[var(--hero-ink)]"
      />
    </label>
  );
}

export function PlaygroundPage() {
  const { locale } = usePreferredLocale();
  const isEn = locale === "en-US";
  const [mode, setMode] = useState<LabMode>("shader");
  const [shader, setShader] = useState<ShaderParams>(DEFAULT_SHADER);
  const [spring, setSpring] = useState<SpringParams>(DEFAULT_SPRING);
  const [surface, setSurface] = useState<SurfaceParams>(DEFAULT_SURFACE);
  const [springExpanded, setSpringExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useDocumentMeta(
    isEn
      ? "Interactive Visual & Motion Playground · OwnAI"
      : "可视化视觉与动效调参台 Playground · OwnAI",
    isEn
      ? "Tune monochrome atmosphere shaders, tactile spring physics, and hairline surfaces live — then export a ready-to-use DESIGN.md for Claude, Codex, and Cursor without logging in."
      : "免登录在线调试克制单色光影背景、物理弹簧微交互与卡片材质层级，一键导出可直接喂给 Claude / Codex / Cursor 的 DESIGN.md 风格规范。",
    { canonical: "https://ownai.icu/playground" },
  );

  const generatedDesignMd = useMemo(() => {
    if (mode === "shader") {
      const toneDesc =
        shader.tone < 35 ? "cool obsidian slate" : shader.tone > 65 ? "warm charcoal stone" : "pure neutral monochrome";
      return [
        "# DESIGN.md — Monochrome Atmosphere Surface (OwnAI Playground)",
        "",
        "## Background & Shader Parameters",
        `- **Tone Temperature**: ${shader.tone}/100 (${toneDesc})`,
        `- **Time Flow Speed**: ${shader.speed.toFixed(2)}x (smooth radial luminance drift)`,
        `- **Film Grain Intensity**: ${shader.grain} (subtle tactile matte texture)`,
        `- **Luminance Contrast**: ${shader.contrast.toFixed(2)}`,
        "",
        "## Guardrails",
        "- Keep palette strictly neutral monochrome / obsidian; NEVER inject neon cyan/violet gradients.",
        "- Background animation must remain pure time-based; do NOT attach mouse-follow horizontal sway.",
        "- Pair with crisp 1px borders (`rgba(255,255,255,0.09)`) and `-0.03em` display tracking.",
      ].join("\n");
    }

    if (mode === "spring") {
      return [
        "# DESIGN.md — Tactile Spring Micro-Interactions (OwnAI Playground)",
        "",
        "## Motion Tokens",
        `- **Framer Motion Spring**: \`{ type: "spring", stiffness: ${spring.stiffness}, damping: ${spring.damping} }\``,
        `- **Press Feedback**: \`whileTap={{ scale: ${spring.pressScale.toFixed(2)} }}\``,
        `- **Control Corner Radius**: \`${spring.radius}px\``,
        `- **CSS Fallback Curve**: \`cubic-bezier(0.22, 1, 0.36, 1) 180ms\``,
        "",
        "## Guardrails",
        "- Reserve physical spring curves for tactile controls, state toggles, and panel expansions.",
        "- Avoid heavy bounce overshoot (`damping < 14`) on primary business buttons; keep layout jitter zero.",
      ].join("\n");
    }

    return [
      "# DESIGN.md — Surface, Hairline & Elevation Tokens (OwnAI Playground)",
      "",
      "## Surface Tokens",
      `- **Backdrop Blur**: \`backdrop-filter: blur(${surface.blur}px)\``,
      `- **Hairline Border**: \`1px solid rgba(255, 255, 255, ${(surface.borderAlpha / 100).toFixed(2)})\` (dark) / \`rgba(9, 9, 11, ${(surface.borderAlpha / 100).toFixed(2)})\` (light)`,
      `- **Card Radius**: \`${surface.radius}px\``,
      `- **Ambient Elevation**: \`0 ${surface.elevation}px ${surface.elevation * 2}px -${Math.round(surface.elevation * 0.7)}px rgba(0, 0, 0, 0.32)\``,
      "",
      "## Guardrails",
      "- Prefer 1px hairline separation and subtle tonal elevation over glowing outlines or colored drop shadows.",
      "- Maintain clean contrast ratios in both light and dark themes across 1440px desktop and 390px mobile.",
    ].join("\n");
  }, [mode, shader, spring, surface]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedDesignMd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleReset = () => {
    if (mode === "shader") setShader(DEFAULT_SHADER);
    else if (mode === "spring") setSpring(DEFAULT_SPRING);
    else setSurface(DEFAULT_SURFACE);
  };

  return (
    <div className="page-surface min-h-screen bg-[var(--hero-bg)] text-[var(--hero-ink)]">
      <Navbar />
      <main className="mx-auto w-full max-w-[1160px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-[var(--hero-border)] pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[680px]">
            <h1 className="text-[28px] font-semibold tracking-[-0.04em] sm:text-[36px]">
              {isEn ? "Visual & Motion Playground" : "视觉与动效实时调参台"}
            </h1>
            <p className="mt-2.5 text-[14px] leading-7 text-[var(--hero-muted)]">
              {isEn
                ? "Dial in restrained surfaces, monochrome shaders, and spring physics with zero login — then copy the exact DESIGN.md straight into Claude Code, Codex, or Cursor."
                : "免登录实时调试克制光影背景、物理弹簧手感与材质边框层级，调到满意后一键复制成 DESIGN.md 喂给 Claude / Codex / Cursor。"}
            </p>
          </div>
          <Link
            to="/frontend-prompts"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3.5 text-[13px] font-medium text-[var(--hero-ink)] transition-colors hover:border-[var(--hero-ink)]/30 sm:self-auto"
          >
            <span>{isEn ? "Browse 940+ Visual Refs" : "浏览 940+ 完整视觉参考"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {(
            [
              { id: "shader", zh: "单色光影背景", en: "Atmosphere Shader" },
              { id: "spring", zh: "物理弹簧微交互", en: "Spring Physics" },
              { id: "surface", zh: "材质与描边层级", en: "Surface & Hairline" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={cn(
                "h-9 cursor-pointer rounded-[9px] border px-3.5 text-[13px] font-medium transition-colors",
                mode === item.id
                  ? "border-[var(--hero-ink)] bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                  : "border-[var(--hero-border)] bg-[var(--hero-surface)] text-[var(--hero-muted)] hover:text-[var(--hero-ink)]",
              )}
            >
              {isEn ? item.en : item.zh}
            </button>
          ))}
        </div>

        <section className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          {/* Live Interactive Stage */}
          <div className="flex flex-col overflow-hidden rounded-[18px] border border-[var(--hero-border)] bg-[var(--hero-surface)]">
            <div className="relative flex min-h-[340px] flex-1 items-center justify-center overflow-hidden bg-[#0c0c0e] p-6 sm:min-h-[420px]">
              {mode === "shader" ? (
                <>
                  <div className="absolute inset-0">
                    <MonochromeShaderCanvas params={shader} />
                  </div>
                  <div className="relative z-10 max-w-[440px] text-center text-white">
                    <h2 className="text-[24px] font-semibold tracking-[-0.03em] sm:text-[30px]">
                      {isEn ? "Calm, High-Craft Surfaces" : "克制而有呼吸感的界面底色"}
                    </h2>
                    <p className="mt-2.5 text-[13px] leading-6 text-white/68">
                      {isEn
                        ? "Pure time-driven tonal movement without neon gradients or distracting cursor sway."
                        : "纯时间驱动的细腻光影流动，无荧光紫蓝渐变、无多余鼠标晃动。"}
                    </p>
                  </div>
                </>
              ) : null}

              {mode === "spring" ? (
                <div className="flex w-full max-w-[380px] flex-col items-center gap-5">
                  <motion.button
                    type="button"
                    onClick={() => setSpringExpanded((prev) => !prev)}
                    whileTap={{ scale: spring.pressScale }}
                    transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                    style={{ borderRadius: `${spring.radius}px` }}
                    className="inline-flex h-11 cursor-pointer items-center justify-center bg-white px-6 text-[14px] font-semibold text-[#111111]"
                  >
                    {isEn ? "Press & Toggle Spring" : "点击实测物理弹簧回弹"}
                  </motion.button>

                  <motion.div
                    layout
                    transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                    style={{ borderRadius: `${spring.radius}px` }}
                    className="w-full overflow-hidden border border-white/12 bg-[#141417] p-4 text-white"
                  >
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium">
                        {isEn ? "Interactive State Panel" : "弹簧展开状态面板"}
                      </span>
                      <span className="font-mono text-[11px] text-white/55">
                        k={spring.stiffness} · c={spring.damping}
                      </span>
                    </div>
                    {springExpanded ? (
                      <motion.p
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                        className="mt-3 border-t border-white/10 pt-3 text-[12.5px] leading-6 text-white/70"
                      >
                        {isEn
                          ? "Notice the zero-jitter settling response. Export these exact stiffness and damping tokens straight into your DESIGN.md."
                          : "感受无过冲抖动的阻尼落位质感。调到顺手后可直接把这组刚度与阻尼参数导出成 DESIGN.md。"}
                      </motion.p>
                    ) : null}
                  </motion.div>
                </div>
              ) : null}

              {mode === "surface" ? (
                <div className="relative flex w-full items-center justify-center py-6">
                  <div
                    className="pointer-events-none absolute inset-6 rounded-[24px] opacity-40"
                    style={{
                      backgroundImage:
                        "radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)",
                      backgroundSize: "18px 18px",
                    }}
                  />
                  <div
                    className="relative z-10 w-full max-w-[360px] p-6 text-white transition-all duration-150"
                    style={{
                      borderRadius: `${surface.radius}px`,
                      backgroundColor: "rgba(24, 24, 27, 0.72)",
                      backdropFilter: `blur(${surface.blur}px)`,
                      border: `1px solid rgba(255, 255, 255, ${(surface.borderAlpha / 100).toFixed(2)})`,
                      boxShadow: `0 ${surface.elevation}px ${surface.elevation * 2}px -${Math.round(
                        surface.elevation * 0.65,
                      )}px rgba(0, 0, 0, 0.68)`,
                    }}
                  >
                    <p className="text-[12px] text-white/55">
                      {isEn ? "Surface Calibration" : "材质层级实时预览"}
                    </p>
                    <h3 className="mt-1.5 text-[20px] font-semibold tracking-[-0.025em]">
                      {isEn ? "Hairline Precision Card" : "1px 高光描边与景深卡片"}
                    </h3>
                    <p className="mt-2 text-[13px] leading-6 text-white/65">
                      {isEn
                        ? "Adjust blur, hairline opacity, radius, and ambient depth to calibrate clean visual hierarchy."
                        : "通过微调毛玻璃模糊、1px 边框不透明度与阴影景深，精确控制卡片在深/浅底色上的克制层次。"}
                    </p>
                    <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[12px] tabular-nums text-white/75">
                      <span>blur {surface.blur}px</span>
                      <span>border {surface.borderAlpha}%</span>
                      <span>r={surface.radius}px</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="border-t border-[var(--hero-border)] bg-[var(--hero-bg)] px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[var(--hero-muted)]">
                  {isEn ? "Exportable DESIGN.md" : "实时生成的 DESIGN.md 参数规范"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--hero-ink)] px-3 text-[12px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>
                    {copied
                      ? isEn
                        ? "Copied"
                        : "已复制"
                      : isEn
                        ? "Copy DESIGN.md"
                        : "复制定制 DESIGN.md"}
                  </span>
                </button>
              </div>
              <pre className="mt-3 max-h-[190px] overflow-auto rounded-[10px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-3 font-mono text-[11.5px] leading-5 text-[var(--hero-ink)] whitespace-pre-wrap">
                {generatedDesignMd}
              </pre>
            </div>
          </div>

          {/* Right Parameter Controls */}
          <aside className="flex flex-col justify-between rounded-[18px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between border-b border-[var(--hero-border)] pb-4">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--hero-muted)]" />
                  <h2 className="text-[15px] font-semibold tracking-[-0.02em]">
                    {isEn ? "Parameters" : "参数调节"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-[12px] text-[var(--hero-muted)] hover:text-[var(--hero-ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isEn ? "Reset" : "重置"}</span>
                </button>
              </div>

              <div className="mt-5 space-y-5">
                {mode === "shader" ? (
                  <>
                    <ControlSlider
                      label={isEn ? "Color Temperature (Cool → Warm)" : "色调温（冷曜石 → 暖灰石）"}
                      valueLabel={`${shader.tone}`}
                      min={0}
                      max={100}
                      step={1}
                      value={shader.tone}
                      onChange={(tone) => setShader((s) => ({ ...s, tone }))}
                    />
                    <ControlSlider
                      label={isEn ? "Flow Speed" : "流动速度"}
                      valueLabel={`${shader.speed.toFixed(2)}x`}
                      min={0.2}
                      max={2.0}
                      step={0.05}
                      value={shader.speed}
                      onChange={(speed) => setShader((s) => ({ ...s, speed }))}
                    />
                    <ControlSlider
                      label={isEn ? "Film Grain" : "颗粒质感"}
                      valueLabel={`${shader.grain}`}
                      min={0}
                      max={28}
                      step={1}
                      value={shader.grain}
                      onChange={(grain) => setShader((s) => ({ ...s, grain }))}
                    />
                    <ControlSlider
                      label={isEn ? "Contrast" : "光影对比度"}
                      valueLabel={shader.contrast.toFixed(2)}
                      min={0.6}
                      max={1.5}
                      step={0.04}
                      value={shader.contrast}
                      onChange={(contrast) => setShader((s) => ({ ...s, contrast }))}
                    />
                  </>
                ) : null}

                {mode === "spring" ? (
                  <>
                    <ControlSlider
                      label={isEn ? "Stiffness" : "弹簧刚度 (stiffness)"}
                      valueLabel={`${spring.stiffness}`}
                      min={180}
                      max={640}
                      step={10}
                      value={spring.stiffness}
                      onChange={(stiffness) => setSpring((s) => ({ ...s, stiffness }))}
                    />
                    <ControlSlider
                      label={isEn ? "Damping" : "阻尼系数 (damping)"}
                      valueLabel={`${spring.damping}`}
                      min={12}
                      max={48}
                      step={1}
                      value={spring.damping}
                      onChange={(damping) => setSpring((s) => ({ ...s, damping }))}
                    />
                    <ControlSlider
                      label={isEn ? "Corner Radius" : "控件圆角"}
                      valueLabel={`${spring.radius}px`}
                      min={6}
                      max={22}
                      step={1}
                      value={spring.radius}
                      onChange={(radius) => setSpring((s) => ({ ...s, radius }))}
                    />
                    <ControlSlider
                      label={isEn ? "Tap Press Scale" : "按压缩放比例"}
                      valueLabel={spring.pressScale.toFixed(2)}
                      min={0.92}
                      max={0.99}
                      step={0.01}
                      value={spring.pressScale}
                      onChange={(pressScale) => setSpring((s) => ({ ...s, pressScale }))}
                    />
                  </>
                ) : null}

                {mode === "surface" ? (
                  <>
                    <ControlSlider
                      label={isEn ? "Backdrop Blur" : "毛玻璃模糊半径"}
                      valueLabel={`${surface.blur}px`}
                      min={0}
                      max={24}
                      step={1}
                      value={surface.blur}
                      onChange={(blur) => setSurface((s) => ({ ...s, blur }))}
                    />
                    <ControlSlider
                      label={isEn ? "Border Opacity" : "1px 边框不透明度"}
                      valueLabel={`${surface.borderAlpha}%`}
                      min={4}
                      max={26}
                      step={1}
                      value={surface.borderAlpha}
                      onChange={(borderAlpha) => setSurface((s) => ({ ...s, borderAlpha }))}
                    />
                    <ControlSlider
                      label={isEn ? "Card Radius" : "卡片圆角"}
                      valueLabel={`${surface.radius}px`}
                      min={8}
                      max={24}
                      step={1}
                      value={surface.radius}
                      onChange={(radius) => setSurface((s) => ({ ...s, radius }))}
                    />
                    <ControlSlider
                      label={isEn ? "Elevation Depth" : "环境阴影景深"}
                      valueLabel={`${surface.elevation}px`}
                      min={8}
                      max={44}
                      step={2}
                      value={surface.elevation}
                      onChange={(elevation) => setSurface((s) => ({ ...s, elevation }))}
                    />
                  </>
                ) : null}
              </div>
            </div>

            <div className="mt-8 border-t border-[var(--hero-border)] pt-5">
              <p className="text-[12.5px] leading-6 text-[var(--hero-muted)]">
                {isEn
                  ? "Want full page compositions, real 60fps reference videos, and multi-reference Style Boards? New accounts get 2 free full DESIGN.md exports."
                  : "需要整页视觉参考、60fps 真实交互录屏与多图风格板融合？新注册账号可免费体验 2 次完整 DESIGN.md 导出。"}
              </p>
              <Link
                to="/frontend-prompts"
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[9px] bg-[var(--hero-ink)] px-4 text-[13px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90"
              >
                <span>{isEn ? "Open Visual Reference Library" : "进入 940+ 视觉参考库"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>
        </section>
      </main>
      <Footer />
    </div>
  );
}

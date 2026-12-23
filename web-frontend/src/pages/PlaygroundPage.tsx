import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Copy, Moon, RotateCcw, SlidersHorizontal, Sun } from "lucide-react";
import { Navbar } from "@/components/home/Navbar";
import { Footer } from "@/components/home/Footer";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { usePreferredLocale } from "@/lib/locale";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

type LabMode = "shader" | "spring" | "surface";
type StageTheme = "light" | "dark";

interface ShaderParams {
  tone: number; // 0 = cool slate, 50 = pure neutral, 100 = warm stone
  speed: number; // 0.2 - 2.0
  grain: number; // 0 - 28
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

const DEFAULT_SHADER: ShaderParams = { tone: 30, speed: 0.8, grain: 10, contrast: 1.1 };
const DEFAULT_SPRING: SpringParams = { stiffness: 420, damping: 28, radius: 12, pressScale: 0.96 };
const DEFAULT_SURFACE: SurfaceParams = { blur: 14, borderAlpha: 14, radius: 16, elevation: 24 };

function MonochromeShaderCanvas({
  params,
  stageTheme,
}: {
  params: ShaderParams;
  stageTheme: StageTheme;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Pre-build a crisp repeatable film-grain tile once so 60fps rendering stays sharp & lightweight
  useEffect(() => {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tCtx = tile.getContext("2d");
    if (!tCtx) return;
    const img = tCtx.createImageData(tile.width, tile.height);
    const data = img.data;
    let seed = 133791;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 255;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    tCtx.putImageData(img, 0, 0);
    grainCanvasRef.current = tile;
  }, []);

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
      const warmth = (params.tone - 50) / 50; // -1 cool slate -> +1 warm stone
      const isDark = stageTheme === "dark";

      // Pure time-driven restrained monochrome atmosphere (strictly zero mouse-follow sway)
      if (isDark) {
        const baseR = Math.round(16 + warmth * 14);
        const baseG = Math.round(16 + warmth * 8);
        const baseB = Math.round(18 - warmth * 12);
        ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
        ctx.fillRect(0, 0, w, h);

        const blobs = [
          {
            x: w * (0.28 + Math.sin(elapsed * 0.45) * 0.09),
            y: h * (0.32 + Math.cos(elapsed * 0.36) * 0.1),
            r: Math.max(w, h) * 0.56,
            alpha: 0.25 * params.contrast,
            delta: 86,
          },
          {
            x: w * (0.74 + Math.cos(elapsed * 0.34) * 0.08),
            y: h * (0.66 + Math.sin(elapsed * 0.41) * 0.09),
            r: Math.max(w, h) * 0.52,
            alpha: 0.2 * params.contrast,
            delta: 64,
          },
          {
            x: w * (0.5 + Math.sin(elapsed * 0.26 + 1.5) * 0.11),
            y: h * (0.48 + Math.cos(elapsed * 0.3 + 0.9) * 0.08),
            r: Math.max(w, h) * 0.4,
            alpha: 0.14 * params.contrast,
            delta: 112,
          },
        ];

        for (const blob of blobs) {
          const grad = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
          const cr = Math.min(248, Math.max(24, Math.round(baseR + blob.delta + warmth * 26)));
          const cg = Math.min(248, Math.max(24, Math.round(baseG + blob.delta + warmth * 14)));
          const cb = Math.min(248, Math.max(24, Math.round(baseB + blob.delta - warmth * 20)));
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.48, blob.alpha)})`);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        // Light alabaster / warm paper / cool mist monochrome surface
        const baseR = Math.round(241 + warmth * 9);
        const baseG = Math.round(241 + warmth * 5);
        const baseB = Math.round(243 - warmth * 10);
        ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
        ctx.fillRect(0, 0, w, h);

        const blobs = [
          {
            x: w * (0.28 + Math.sin(elapsed * 0.45) * 0.09),
            y: h * (0.32 + Math.cos(elapsed * 0.36) * 0.1),
            r: Math.max(w, h) * 0.56,
            alpha: 0.22 * params.contrast,
            shade: -54,
          },
          {
            x: w * (0.74 + Math.cos(elapsed * 0.34) * 0.08),
            y: h * (0.68 + Math.sin(elapsed * 0.41) * 0.09),
            r: Math.max(w, h) * 0.52,
            alpha: 0.17 * params.contrast,
            shade: -42,
          },
          {
            x: w * (0.52 + Math.sin(elapsed * 0.26 + 1.5) * 0.1),
            y: h * (0.45 + Math.cos(elapsed * 0.3 + 0.9) * 0.08),
            r: Math.max(w, h) * 0.38,
            alpha: 0.42 * params.contrast,
            shade: 14,
          },
        ];

        for (const blob of blobs) {
          const grad = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
          const cr = Math.min(255, Math.max(150, Math.round(baseR + blob.shade + warmth * 16)));
          const cg = Math.min(255, Math.max(150, Math.round(baseG + blob.shade + warmth * 8)));
          const cb = Math.min(255, Math.max(150, Math.round(baseB + blob.shade - warmth * 14)));
          grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${Math.min(0.5, blob.alpha)})`);
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
      }

      if (params.grain > 0 && grainCanvasRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.22, (params.grain / 28) * (isDark ? 0.16 : 0.12));
        ctx.globalCompositeOperation = isDark ? "overlay" : "multiply";
        const pattern = ctx.createPattern(grainCanvasRef.current, "repeat");
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [params, stageTheme]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={440}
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
  const { theme } = useTheme();
  const isEn = locale === "en-US";
  const [mode, setMode] = useState<LabMode>("shader");
  // Surface & Elevation defaults to light stage so ambient drop shadows are unmistakable; user can toggle light/dark anytime
  const [stageThemeByMode, setStageThemeByMode] = useState<Record<LabMode, StageTheme>>(() => ({
    shader: "dark",
    spring: theme === "light" ? "light" : "dark",
    surface: "light",
  }));
  const stageTheme = stageThemeByMode[mode];
  const isDarkStage = stageTheme === "dark";

  const [shader, setShader] = useState<ShaderParams>(DEFAULT_SHADER);
  const [spring, setSpring] = useState<SpringParams>(DEFAULT_SPRING);
  const [surface, setSurface] = useState<SurfaceParams>(DEFAULT_SURFACE);
  const [springTab, setSpringTab] = useState<number>(0);
  const [springExpanded, setSpringExpanded] = useState(true);
  const [copied, setCopied] = useState(false);

  const setStageTheme = (next: StageTheme) => {
    setStageThemeByMode((prev) => ({ ...prev, [mode]: next }));
  };

  useDocumentMeta(
    isEn
      ? "Interactive Visual & Motion Playground · OwnAI"
      : "可视化视觉与动效调参台 Playground · OwnAI",
    isEn
      ? "Tune monochrome atmosphere shaders, tactile spring physics, and light/dark hairline surfaces live — then export a ready-to-use DESIGN.md for Claude, Codex, and Cursor without logging in."
      : "免登录在线调试克制单色光影背景、物理弹簧微交互与深浅双态卡片材质阴影，一键导出可直接喂给 Claude / Codex / Cursor 的 DESIGN.md 风格规范。",
    { canonical: "https://ownai.icu/playground" },
  );

  // Real damped harmonic oscillator analysis: zeta = damping / (2 * sqrt(stiffness))
  const springPhysicsMeta = useMemo(() => {
    const omega0 = Math.sqrt(spring.stiffness);
    const zeta = spring.damping / (2 * omega0);
    const estMs = Math.round(Math.min(900, Math.max(120, (4.2 / Math.max(0.25, zeta * omega0)) * 1000)));
    if (zeta < 0.55) {
      return {
        zeta,
        estMs,
        labelZh: "明显回弹（Under-damped）",
        labelEn: "Playful Bounce (Under-damped)",
        cssCurve: `cubic-bezier(0.18, 1.28, 0.32, 1) ${estMs}ms`,
      };
    }
    if (zeta < 0.85) {
      return {
        zeta,
        estMs,
        labelZh: "利落微弹（Snappy Spring）",
        labelEn: "Snappy Spring (Slight Overshoot)",
        cssCurve: `cubic-bezier(0.22, 1.12, 0.36, 1) ${estMs}ms`,
      };
    }
    return {
      zeta,
      estMs,
      labelZh: "无过冲阻尼（Critically Damped）",
      labelEn: "Zero-Overshoot (Critically Damped)",
      cssCurve: `cubic-bezier(0.22, 1, 0.36, 1) ${estMs}ms`,
    };
  }, [spring.damping, spring.stiffness]);

  const surfaceCss = useMemo(() => {
    const borderRatio = (surface.borderAlpha / 100).toFixed(2);
    const ambientY = surface.elevation;
    const ambientBlur = Math.round(surface.elevation * 2.1);
    const ambientSpread = -Math.round(surface.elevation * 0.35);
    const lightShadow = `0 1px 2px rgba(9, 9, 11, 0.05), 0 ${Math.round(ambientY * 0.35)}px ${Math.round(ambientY * 0.9)}px -4px rgba(9, 9, 11, 0.08), 0 ${ambientY}px ${ambientBlur}px ${ambientSpread}px rgba(9, 9, 11, 0.16)`;
    // In dark mode, black drop shadows vanish on dark canvases; real dark elevation uses subtle tonal lift + top specular rim highlight
    const rimAlpha = Math.min(0.26, 0.04 + (surface.elevation / 44) * 0.18).toFixed(2);
    const darkLiftStep = Math.round(20 + (surface.elevation / 44) * 20); // rgb(20..40)
    const darkShadow = `inset 0 1px 0 rgba(255, 255, 255, ${rimAlpha}), 0 ${ambientY}px ${ambientBlur}px ${ambientSpread}px rgba(0, 0, 0, 0.55)`;
    return {
      borderRatio,
      lightShadow,
      darkShadow,
      rimAlpha,
      darkBg: `rgba(${darkLiftStep}, ${darkLiftStep}, ${darkLiftStep + 3}, 0.68)`,
      lightBg: "rgba(255, 255, 255, 0.72)",
    };
  }, [surface]);

  const generatedDesignMd = useMemo(() => {
    if (mode === "shader") {
      const toneDesc =
        shader.tone < 35 ? "cool slate" : shader.tone > 65 ? "warm stone" : "pure neutral monochrome";
      const polarity = isDarkStage ? "Dark Obsidian" : "Light Alabaster / Paper Mist";
      return [
        `# DESIGN.md — Monochrome Atmosphere Surface (${polarity})`,
        "",
        "## Background & Shader Parameters",
        `- **Surface Polarity**: ${polarity}`,
        `- **Tone Temperature**: ${shader.tone}/100 (${toneDesc})`,
        `- **Time Flow Speed**: ${shader.speed.toFixed(2)}x (smooth radial luminance drift)`,
        `- **Film Grain Intensity**: ${shader.grain}/28 (fine tactile texture)`,
        `- **Luminance Contrast**: ${shader.contrast.toFixed(2)}`,
        "",
        "## Guardrails",
        "- Keep palette strictly neutral monochrome; NEVER inject neon cyan/violet gradients.",
        "- Background animation must remain pure time-based; do NOT attach mouse-follow horizontal sway.",
        `- Pair with crisp 1px borders (${isDarkStage ? "`rgba(255,255,255,0.09)`" : "`rgba(9,9,11,0.09)`"}) and \`-0.03em\` display tracking.`,
      ].join("\n");
    }

    if (mode === "spring") {
      return [
        "# DESIGN.md — Tactile Spring Micro-Interactions (OwnAI Playground)",
        "",
        "## Motion Tokens",
        `- **Framer Motion Spring**: \`{ type: "spring", stiffness: ${spring.stiffness}, damping: ${spring.damping} }\``,
        `- **Damping Ratio (ζ)**: \`${springPhysicsMeta.zeta.toFixed(2)}\` — ${springPhysicsMeta.labelEn}`,
        `- **Press Feedback**: \`whileTap={{ scale: ${spring.pressScale.toFixed(2)} }}\``,
        `- **Control Corner Radius**: \`${spring.radius}px\``,
        `- **CSS Fallback Curve**: \`${springPhysicsMeta.cssCurve}\``,
        "",
        "## Guardrails",
        "- Reserve under-damped springs (ζ < 0.7) for playful pills/toggles; use critically damped curves (ζ ≥ 0.85) for dialogs and data panels.",
        "- Keep layout jitter zero and avoid animating width/height directly when `transform` / `layout` suffices.",
      ].join("\n");
    }

    return [
      `# DESIGN.md — Surface, Hairline & Elevation Tokens (${isDarkStage ? "Dark Mode" : "Light Mode"})`,
      "",
      "## Surface Tokens",
      `- **Backdrop Blur**: \`backdrop-filter: blur(${surface.blur}px)\``,
      `- **Card Radius**: \`${surface.radius}px\``,
      isDarkStage
        ? `- **Dark Surface Fill (Tonal Lift)**: \`${surfaceCss.darkBg}\``
        : `- **Light Surface Fill**: \`${surfaceCss.lightBg}\``,
      isDarkStage
        ? `- **Hairline Border**: \`1px solid rgba(255, 255, 255, ${surfaceCss.borderRatio})\``
        : `- **Hairline Border**: \`1px solid rgba(9, 9, 11, ${surfaceCss.borderRatio})\``,
      isDarkStage
        ? `- **Dark Elevation (Top Rim Highlight + Deep Shadow)**: \`box-shadow: ${surfaceCss.darkShadow}\``
        : `- **Light Layered Ambient Shadow**: \`box-shadow: ${surfaceCss.lightShadow}\``,
      "",
      "## Elevation Rationality Guardrails",
      "- On light surfaces, convey depth via multi-layered neutral ambient shadows (`0 1px 2px` contact + soft ambient spread) paired with subtle hairline borders.",
      "- On dark surfaces, never rely on black drop shadows alone — combine stepped surface luminance lift with a subtle top specular rim (`inset 0 1px 0 rgba(255,255,255,X)`).",
    ].join("\n");
  }, [isDarkStage, mode, shader, spring, springPhysicsMeta, surface, surfaceCss]);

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
                ? "Dial in restrained surfaces, monochrome shaders, and spring physics across light & dark stages — then copy the exact DESIGN.md straight into Claude Code, Codex, or Cursor."
                : "免登录在线调试克制光影背景、物理弹簧手感与深浅双态卡片材质阴影，调到满意后一键复制成 DESIGN.md 喂给 Claude / Codex / Cursor。"}
            </p>
          </div>
          <Link
            to="/frontend-prompts"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] px-3.5 text-[13px] font-medium text-[var(--hero-ink)] transition-colors hover:border-[var(--hero-ink)]/30 sm:self-auto"
          >
            <span>{isEn ? "Browse Visual Refs" : "浏览完整视觉参考库"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "shader", zh: "单色光影背景", en: "Atmosphere Shader" },
                { id: "spring", zh: "物理弹簧微交互", en: "Spring Physics" },
                { id: "surface", zh: "材质与阴影层级", en: "Surface & Elevation" },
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

          {/* Explicit Light / Dark Preview Stage Toggle so shadows, rim highlights & shaders are always inspectable rationally */}
          <div
            className="inline-flex items-center rounded-[9px] border border-[var(--hero-border)] bg-[var(--hero-surface)] p-0.5"
            role="group"
            aria-label={isEn ? "Preview stage theme" : "预览画布底色"}
          >
            <button
              type="button"
              onClick={() => setStageTheme("light")}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                !isDarkStage
                  ? "bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                  : "text-[var(--hero-muted)] hover:text-[var(--hero-ink)]",
              )}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{isEn ? "Light Stage" : "浅色画布"}</span>
            </button>
            <button
              type="button"
              onClick={() => setStageTheme("dark")}
              className={cn(
                "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                isDarkStage
                  ? "bg-[var(--hero-ink)] text-[var(--hero-bg)]"
                  : "text-[var(--hero-muted)] hover:text-[var(--hero-ink)]",
              )}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>{isEn ? "Dark Stage" : "深色画布"}</span>
            </button>
          </div>
        </div>

        <section className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          {/* Live Interactive Stage */}
          <div className="flex flex-col overflow-hidden rounded-[18px] border border-[var(--hero-border)] bg-[var(--hero-surface)]">
            <div
              className={cn(
                "relative flex min-h-[360px] flex-1 items-center justify-center overflow-hidden p-6 transition-colors duration-200 sm:min-h-[430px]",
                isDarkStage ? "bg-[#0d0d10] text-white" : "bg-[#eef0f3] text-[#111113]",
              )}
            >
              {mode === "shader" ? (
                <>
                  <div className="absolute inset-0">
                    <MonochromeShaderCanvas params={shader} stageTheme={stageTheme} />
                  </div>
                  <div
                    className={cn(
                      "relative z-10 max-w-[440px] text-center",
                      isDarkStage ? "text-white" : "text-[#111113]",
                    )}
                  >
                    <h2 className="text-[24px] font-semibold tracking-[-0.03em] sm:text-[30px]">
                      {isEn ? "Calm, High-Craft Surfaces" : "克制而有呼吸感的界面底色"}
                    </h2>
                    <p
                      className={cn(
                        "mt-2.5 text-[13px] leading-6",
                        isDarkStage ? "text-white/68" : "text-black/62",
                      )}
                    >
                      {isEn
                        ? "Pure time-driven tonal movement without neon gradients or distracting cursor sway."
                        : "纯时间驱动的细腻光影流动，无荧光蓝紫渐变、无多余鼠标晃动。"}
                    </p>
                  </div>
                </>
              ) : null}

              {mode === "spring" ? (
                <div className="flex w-full max-w-[400px] flex-col items-center gap-5">
                  {/* Sliding Pill control with z-0 pill + z-10 label & explicit stage colors so light/dark stage never collides with global theme */}
                  <div
                    className="grid w-full grid-cols-3 rounded-[12px] border p-1"
                    style={{
                      backgroundColor: isDarkStage ? "#151519" : "#ffffff",
                      borderColor: isDarkStage ? "rgba(255, 255, 255, 0.12)" : "rgba(17, 17, 19, 0.12)",
                    }}
                  >
                    {[
                      isEn ? "Overview" : "概览",
                      isEn ? "Motion" : "弹簧手感",
                      isEn ? "Tokens" : "参数",
                    ].map((tabLabel, idx) => {
                      const isActive = springTab === idx;
                      return (
                        <button
                          key={tabLabel}
                          type="button"
                          onClick={() => setSpringTab(idx)}
                          className="relative isolate h-9 cursor-pointer text-[12.5px] font-medium transition-colors"
                          style={{
                            color: isActive
                              ? isDarkStage
                                ? "#111113"
                                : "#ffffff"
                              : isDarkStage
                                ? "rgba(255, 255, 255, 0.72)"
                                : "rgba(17, 17, 19, 0.72)",
                          }}
                        >
                          {isActive ? (
                            <motion.span
                              layoutId="playground-spring-pill"
                              transition={{
                                type: "spring",
                                stiffness: spring.stiffness,
                                damping: spring.damping,
                              }}
                              style={{
                                borderRadius: `${Math.max(6, spring.radius - 3)}px`,
                                backgroundColor: isDarkStage ? "#ffffff" : "#111113",
                              }}
                              className="absolute inset-0 z-0"
                            />
                          ) : null}
                          <span className="relative z-10">{tabLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  <motion.button
                    type="button"
                    onClick={() => setSpringExpanded((prev) => !prev)}
                    whileTap={{ scale: spring.pressScale }}
                    transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                    style={{
                      borderRadius: `${spring.radius}px`,
                      backgroundColor: isDarkStage ? "#ffffff" : "#111113",
                      color: isDarkStage ? "#111113" : "#ffffff",
                      boxShadow: isDarkStage ? "none" : "0 6px 18px -6px rgba(9, 9, 11, 0.35)",
                    }}
                    className="inline-flex h-11 cursor-pointer items-center justify-center px-6 text-[14px] font-semibold"
                  >
                    {isEn ? "Press & Toggle Panel" : "按压实测回弹 & 展开面板"}
                  </motion.button>

                  <motion.div
                    layout
                    transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                    style={{
                      borderRadius: `${spring.radius}px`,
                      backgroundColor: isDarkStage ? "#16161b" : "#ffffff",
                      borderColor: isDarkStage ? "rgba(255, 255, 255, 0.12)" : "rgba(17, 17, 19, 0.12)",
                      color: isDarkStage ? "#ffffff" : "#111113",
                      boxShadow: isDarkStage ? "none" : "0 12px 30px -14px rgba(9, 9, 11, 0.16)",
                    }}
                    className="w-full overflow-hidden border p-4"
                  >
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-medium" style={{ color: isDarkStage ? "#ffffff" : "#111113" }}>
                        {isEn ? springPhysicsMeta.labelEn : springPhysicsMeta.labelZh}
                      </span>
                      <span
                        className="font-mono text-[11px] tabular-nums"
                        style={{ color: isDarkStage ? "rgba(255, 255, 255, 0.65)" : "rgba(17, 17, 19, 0.65)" }}
                      >
                        ζ={springPhysicsMeta.zeta.toFixed(2)} · ~{springPhysicsMeta.estMs}ms
                      </span>
                    </div>
                    {springExpanded ? (
                      <motion.p
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: spring.stiffness, damping: spring.damping }}
                        style={{
                          borderColor: isDarkStage ? "rgba(255, 255, 255, 0.12)" : "rgba(17, 17, 19, 0.1)",
                          color: isDarkStage ? "rgba(255, 255, 255, 0.78)" : "rgba(17, 17, 19, 0.75)",
                        }}
                        className="mt-3 border-t pt-3 text-[12.5px] leading-6"
                      >
                        {isEn
                          ? "Click the tabs above or press the button to compare snappy vs bouncy settling. CSS fallback timing recalculates automatically from stiffness & damping."
                          : "点击上方分段滑块或按压按钮，直观感受临界阻尼与回弹差异；下方 DESIGN.md 的阻尼比与 CSS 降级曲线会随参数实时重算。"}
                      </motion.p>
                    ) : null}
                  </motion.div>
                </div>
              ) : null}

              {mode === "surface" ? (
                <div className="relative flex w-full items-center justify-center py-8">
                  {/* High-contrast monochrome backdrop shapes directly behind the card so backdrop-filter blur(0..24px) is unmistakably visible */}
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className={cn(
                        "absolute inset-0",
                        isDarkStage ? "opacity-[0.12]" : "opacity-[0.14]",
                      )}
                      style={{
                        backgroundImage: isDarkStage
                          ? "linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)"
                          : "linear-gradient(to right, rgba(9,9,11,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(9,9,11,0.35) 1px, transparent 1px)",
                        backgroundSize: "32px 32px",
                      }}
                    />
                    <div
                      className={cn(
                        "absolute left-[14%] top-[14%] h-28 w-28 rounded-full",
                        isDarkStage ? "bg-white/22" : "bg-[#111113]/18",
                      )}
                    />
                    <div
                      className={cn(
                        "absolute bottom-[14%] right-[14%] h-24 w-44 rounded-[14px]",
                        isDarkStage ? "bg-white/16" : "bg-[#111113]/14",
                      )}
                    />
                    <div
                      className={cn(
                        "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-mono text-[68px] font-bold tracking-[-0.06em]",
                        isDarkStage ? "text-white/[0.11]" : "text-black/[0.09]",
                      )}
                    >
                      OWNAI
                    </div>
                  </div>

                  <div
                    className={cn(
                      "relative z-10 w-full max-w-[370px] p-6 transition-all duration-150",
                      isDarkStage ? "text-white" : "text-[#111113]",
                    )}
                    style={{
                      borderRadius: `${surface.radius}px`,
                      backgroundColor: isDarkStage ? surfaceCss.darkBg : surfaceCss.lightBg,
                      backdropFilter: `blur(${surface.blur}px)`,
                      WebkitBackdropFilter: `blur(${surface.blur}px)`,
                      border: isDarkStage
                        ? `1px solid rgba(255, 255, 255, ${surfaceCss.borderRatio})`
                        : `1px solid rgba(9, 9, 11, ${surfaceCss.borderRatio})`,
                      boxShadow: isDarkStage ? surfaceCss.darkShadow : surfaceCss.lightShadow,
                    }}
                  >
                    <p
                      className={cn(
                        "text-[12px]",
                        isDarkStage ? "text-white/55" : "text-black/52",
                      )}
                    >
                      {isDarkStage
                        ? isEn
                          ? "Dark Elevation · Tonal Lift + Top Specular Rim"
                          : "深色层级 · 表面提亮 + 顶部高光描边"
                        : isEn
                          ? "Light Elevation · Multi-Layer Ambient Shadow"
                          : "浅色层级 · 多层克制环境阴影"}
                    </p>
                    <h3 className="mt-1.5 text-[20px] font-semibold tracking-[-0.025em]">
                      {isEn ? "Hairline & Elevation Card" : "1px 描边与真实景深卡片"}
                    </h3>
                    <p
                      className={cn(
                        "mt-2 text-[13px] leading-6",
                        isDarkStage ? "text-white/68" : "text-black/62",
                      )}
                    >
                      {isDarkStage
                        ? isEn
                          ? "Dark UI shouldn't rely on black shadows alone: elevation lifts surface tone and sharpens the top 1px specular rim."
                          : "纯黑底上黑色阴影不可见：深色景深通过提高卡片明度层级 + 顶部 1px 高光内描边来表达前后层次。"
                        : isEn
                          ? "On light neutral surfaces, multi-layer ambient shadow and frosted backdrop blur separate foreground cards cleanly."
                          : "在浅色中性画布上拖动阴影景深与毛玻璃模糊半径，可直接观察多层环境阴影与背后几何层的光学虚化变化。"}
                    </p>
                    <div
                      className={cn(
                        "mt-5 flex items-center justify-between border-t pt-4 font-mono text-[12px] tabular-nums",
                        isDarkStage
                          ? "border-white/10 text-white/75"
                          : "border-black/8 text-black/70",
                      )}
                    >
                      <span>blur {surface.blur}px</span>
                      <span>border {surface.borderAlpha}%</span>
                      <span>
                        {isDarkStage ? `rim ${surfaceCss.rimAlpha}` : `elev ${surface.elevation}px`}
                      </span>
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
                  className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-[var(--hero-muted)] hover:text-[var(--hero-ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isEn ? "Reset" : "重置"}</span>
                </button>
              </div>

              <div className="mt-5 space-y-5">
                {mode === "shader" ? (
                  <>
                    <ControlSlider
                      label={isEn ? "Color Temperature (Cool → Warm)" : "色调温（冷岩灰 → 暖石色）"}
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
                      label={
                        isDarkStage
                          ? isEn
                            ? "Tonal Lift & Rim Highlight"
                            : "深色抬升与顶部高光层级"
                          : isEn
                            ? "Ambient Shadow Elevation"
                            : "浅色环境阴影景深"
                      }
                      valueLabel={`${surface.elevation}px`}
                      min={4}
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
                  ? "Want full page compositions, real 60fps reference videos, and curated DESIGN.md specs? New accounts get 2 free full DESIGN.md exports."
                  : "需要整页视觉参考、60fps 真实交互录屏与完整 DESIGN.md 规范？新注册账号可免费体验 2 次完整导出。"}
              </p>
              <Link
                to="/frontend-prompts"
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[9px] bg-[var(--hero-ink)] px-4 text-[13px] font-medium text-[var(--hero-bg)] transition-opacity hover:opacity-90"
              >
                <span>{isEn ? "Open Visual Reference Library" : "进入完整视觉参考库"}</span>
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

package com.yupi.springbootinit.seo;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.Getter;

/**
 * Curated 26 programmatic SEO topic hubs synchronized with frontend {@code seoTopics.ts}.
 * Covers 4 flagship AI coding agents (Codex, Antigravity, Claude Code, Cursor),
 * 6 top-level UI categories, and 16 high-volume child tag hubs.
 */
public final class SeoTopicCatalog {

    private static final long CAT_LANDING = 2125976112830390274L;
    private static final long CAT_SECTIONS = 2125976125031620609L;
    private static final long CAT_WEB_APP = 2125976137631309825L;
    private static final long CAT_SHADER = 2125976147689250818L;
    private static final long CAT_INTERACTIVE = 2125976157499727874L;
    private static final long CAT_MOBILE = 2125976169076006914L;

    private static final List<TopicDef> ALL_TOPICS;
    private static final Map<String, TopicDef> BY_SLUG;

    static {
        List<TopicDef> list = new ArrayList<>();

        // --- Group 1: AI Coding Agent Workflow Hubs (4) ---
        list.add(new TopicDef(
                "codex-ui-prompts",
                "agent",
                "OpenAI Codex UI Prompts & Source Bundles",
                "OpenAI Codex 前端 UI 提示词与源码合集",
                "1,200+ structured UI prompts, HTML/React/Tailwind source bundles & design-token specs built for OpenAI Codex CLI and cloud tasks.",
                "专为 OpenAI Codex CLI 与云端编码任务打造的结构化前端 UI 提示词、React/Tailwind 源码与设计令牌集合，减少反复调试样式的返工。",
                "OpenAI Codex ships production layouts fastest when given explicit layout hierarchy, spacing tokens, and breakpoint rules instead of vague visual adjectives. Paste any OwnAI prompt or extracted OwnAI Design spec directly into Codex CLI or your repository AGENTS.md workflow.",
                "在 Codex CLI 或任务指令中直接附带 OwnAI 的结构化布局层级、Tailwind 令牌与动效规格，可显著提升首版页面还原度与组件复用率。",
                null, Collections.emptyList(),
                Arrays.asList("antigravity-ui-prompts", "claude-code-ui-prompts", "saas-landing-pages", "landing-page-prompts")));

        list.add(new TopicDef(
                "antigravity-ui-prompts",
                "agent",
                "Google Antigravity UI Prompts, Shaders & Web Templates",
                "Google Antigravity 前端提示词与智能体网页模板",
                "Agent-ready landing pages, interactive shaders & MCP design tokens tailored for Google Antigravity IDE autonomous frontend builds.",
                "深度适配 Google Antigravity IDE 的多文件前端模板、GLSL 着色器背景与 MCP 网页设计规范，支持智能体端到端构建与预览验证。",
                "Google Antigravity excels when paired with OwnAI visual previews, design-token tables, and runnable React/HTML source bundles. Use OwnAI Design MCP or copy any curated UI prompt here to guide Antigravity agents through multi-component builds.",
                "将 OwnAI 的真实渲染封面、解构设计令牌或 OwnAI Design MCP 接入 Google Antigravity，让智能体一次生成高水准官网与交互界面。",
                null, Collections.emptyList(),
                Arrays.asList("codex-ui-prompts", "claude-code-ui-prompts", "ai-startup-landing-pages", "glsl-shader-backgrounds")));

        list.add(new TopicDef(
                "claude-code-ui-prompts",
                "agent",
                "Claude Code & Artifacts UI Prompts & React Components",
                "Claude Code 与 Artifacts 前端 UI 提示词及 React 组件",
                "Production-tested React, Tailwind CSS, Framer Motion & Artifacts prompts crafted for Claude Code and Claude Opus/Sonnet workflows.",
                "针对 Claude Code 终端代理与 Claude Artifacts 交互预览优化的 React、Tailwind CSS 与动效提示词及完整源码参考。",
                "Claude Code and Claude Artifacts thrive on crisp component contracts, accessible HTML structure, and concrete state transitions. Every OwnAI entry gives Claude an unambiguous spec with live visual grounding.",
                "配合 Claude Code 与 Artifacts 使用 OwnAI 结构化 UI 规范，清晰定义组件状态、色彩对比与响应式网格，避免生成千篇一律的模板页面。",
                null, Collections.emptyList(),
                Arrays.asList("codex-ui-prompts", "antigravity-ui-prompts", "interactive-ui-components", "web-app-dashboard-prompts")));

        list.add(new TopicDef(
                "cursor-ui-prompts",
                "agent",
                "Cursor IDE Frontend UI Prompts & SaaS Page Library",
                "Cursor IDE 前端提示词与 SaaS 落地页组件库",
                "Copy-ready UI prompts, Tailwind bento sections, dashboards & shaders designed for Cursor Composer and multi-file edits.",
                "为 Cursor Composer 多文件编辑量身整理的前端提示词、Bento 区块、数据仪表盘与动态背景集合。",
                "Feed OwnAI structured specs into Cursor Composer or .cursorrules to scaffold cohesive landing pages, SaaS dashboards, and tactile button micro-interactions in seconds.",
                "将 OwnAI 提示词与设计令牌导入 Cursor Composer，一键生成风格统一的企业级官网、Bento 功能网格与微交互细节。",
                null, Collections.emptyList(),
                Arrays.asList("codex-ui-prompts", "antigravity-ui-prompts", "bento-grid-sections", "saas-landing-pages")));

        // --- Group 2: Core UI Category Hubs (6) ---
        list.add(new TopicDef(
                "landing-page-prompts",
                "category",
                "Landing Page Prompts & Full Website Templates",
                "官网落地页前端提示词合集",
                "650+ curated SaaS, AI startup, 3D WebGL, portfolio, agency & ecommerce landing page UI prompts with visual previews and source bundles.",
                "汇集 650+ SaaS、AI 产品、3D 交互、作品集与品牌电商落地页前端提示词，附真实效果与可运行源码。",
                "Explore complete website architectures covering above-the-fold hero composition, social proof, pricing tiers, typography pairing, and responsive grids for Codex, Antigravity, Claude, and Cursor.",
                "覆盖首屏叙事、客户证言、定价矩阵与响应式排版的高转换官网结构，适合在 Codex、Antigravity 与 Claude 中直接复刻。",
                CAT_LANDING, Collections.emptyList(),
                Arrays.asList("saas-landing-pages", "ai-startup-landing-pages", "3d-immersive-websites", "portfolio-agency-websites")));

        list.add(new TopicDef(
                "ui-section-prompts",
                "category",
                "UI Section & Page Block Prompts (Hero, Bento, Pricing, FAQ)",
                "网页核心页面区块提示词（Hero / Bento / Pricing / FAQ）",
                "Modular website section prompts including Bento feature grids, hero headers, pricing comparison tables, testimonials, navbars & footers.",
                "模块化网页核心区块提示词：包含 Bento 网格、首屏、价格方案、用户评价、徽标墙与高转化导航页脚。",
                "Drop proven page sections straight into your codebase instead of redesigning common SaaS patterns from scratch. Ideal for iterative section-by-section builds in Antigravity and Codex.",
                "无需从零构思常见官网模块，按区块挑选高完成度布局规范并交由 AI 编程助手拼接落地。",
                CAT_SECTIONS, Collections.emptyList(),
                Arrays.asList("bento-grid-sections", "pricing-table-sections", "hero-section-prompts", "navbar-footer-sections")));

        list.add(new TopicDef(
                "mobile-app-ui-prompts",
                "category",
                "Mobile App UI & iOS Screen Prompts",
                "移动端 App 界面与交互提示词",
                "Mobile-first health dashboards, AI chat screens, event discovery maps, news feeds & onboarding flows for React Native and mobile web.",
                "精选移动端首页、健康运动、生活服务、AI 对话、地图探索、活动日程与引导页界面设计提示词。",
                "Craft tactile iOS and mobile web experiences with clean thumb-zone navigation, card hierarchy, and crisp typography.",
                "聚焦移动端拇指交互热区、卡片信息密度与流畅导航壳设计，适配 React Native 与响应式 H5 开发。",
                CAT_MOBILE, Collections.emptyList(),
                Arrays.asList("mobile-health-dashboards", "claude-code-ui-prompts", "interactive-ui-components")));

        list.add(new TopicDef(
                "interactive-ui-components",
                "category",
                "Interactive UI Components & Tactile Micro-Animations",
                "交互组件与精细微动效提示词",
                "Morphing buttons, sliding pill tabs, 3D tilt cards, accordion reveals, spring modals & particle clears built for high-craft interfaces.",
                "涵盖按钮、菜单、选项卡、输入框、状态反馈、加载、卡片与轮播转场的高质感微交互源码与提示词。",
                "Elevate perceived product quality with hardware-accelerated CSS, spring physics, and zero-jank micro-interactions ready to paste into React or vanilla projects.",
                "通过细腻的弹簧物理反馈、过渡编排与微动效细节拉开界面质感差距，提供完整提示词与动效逻辑说明。",
                CAT_INTERACTIVE, Collections.emptyList(),
                Arrays.asList("micro-interaction-buttons", "ui-section-prompts", "glsl-shader-backgrounds")));

        list.add(new TopicDef(
                "web-app-dashboard-prompts",
                "category",
                "Web App, Admin Shell & Analytics Dashboard Prompts",
                "Web 应用、AI 工作台与仪表盘提示词",
                "Production Web app shells, AI agent monitoring consoles, analytics KPI dashboards, onboarding wizards & split-screen authentication UIs.",
                "包含仪表盘、AI 工作台、监控面板、登录注册、新手引导与后台布局的生产级前端参考。",
                "Build dense, legible SaaS workspaces and AI control planes without clutter. Includes dark and light surface palettes, chart framing, and auth flows.",
                "专为高信息密度 SaaS 控制台与 AI 工作台设计的布局架构，兼顾清晰的数据可视化层级与表单校验体验。",
                CAT_WEB_APP, Collections.emptyList(),
                Arrays.asList("analytics-dashboard-ui", "auth-login-ui", "antigravity-ui-prompts")));

        list.add(new TopicDef(
                "glsl-shader-backgrounds",
                "category",
                "GLSL Shader & Generative Motion Background Prompts",
                "GLSL 着色器与动态背景提示词",
                "Interactive GLSL fragment shaders, breathing agent dot-matrix fields, liquid aurora meshes & ambient light pulses for React/Canvas/WebGL.",
                "精选可直接用于网站首屏和 AI 智能体状态展示的点阵流场、光影脉冲、流体极光与像素网格提示词。",
                "Stand out visually with GPU-friendly GLSL shaders, dot-matrix agent state visualizers, and subtle ambient glow backgrounds that keep foreground typography readable.",
                "收录专为 AI 产品状态可视化与科技官网首屏设计的实时粒子点阵、极光流体与低功耗光影背景代码。",
                CAT_SHADER, Collections.emptyList(),
                Arrays.asList("particle-dot-matrix-shaders", "3d-immersive-websites", "antigravity-ui-prompts")));

        // --- Group 3: High-Intent Tag Vertical Hubs (16) ---
        list.add(new TopicDef(
                "saas-landing-pages",
                "tag",
                "SaaS & Enterprise Landing Page UI Prompts",
                "SaaS 与企业服务官网落地页提示词",
                "340+ B2B SaaS & developer tool landing page UI prompts featuring clean value propositions, pricing tables, bento grids & trust signals.",
                "340+ 高水准 B2B SaaS 与开发者工具官网前端提示词，覆盖首屏价值主张、产品截图展示与企业级信任背书布局。",
                "Curated SaaS homepages modeled after modern developer tools and enterprise cloud platforms, ready for Codex, Antigravity, and Claude Code.",
                "参考现代开发者工具与云服务品牌的视觉节奏，快速落地兼具专业感与高转换率的 SaaS 官网。",
                CAT_LANDING, Collections.singletonList(2128089757320249346L),
                Arrays.asList("landing-page-prompts", "pricing-table-sections", "bento-grid-sections", "codex-ui-prompts")));

        list.add(new TopicDef(
                "ai-startup-landing-pages",
                "tag",
                "AI & Deep-Tech Product Website Prompts",
                "AI 与硬科技产品官网落地页提示词",
                "90+ AI startup, robotics, LLM platform & deep-tech website UI prompts featuring dark atmospheric lighting, live agent demos & waitlist heroes.",
                "90+ 人工智能、具身智能机器人与硬科技产品官网提示词，突出深空科技感光影、产品交互演示与高精度排版。",
                "Launch AI products with credible visual hierarchy — interactive model benchmarks, terminal previews, and luminous dark-mode layouts.",
                "融合深色发光曲面、实时模型能力演示与极简科技排版，帮 AI 创业团队迅速完成高质量官网上线。",
                CAT_LANDING, Collections.singletonList(2128089759127994369L),
                Arrays.asList("antigravity-ui-prompts", "glsl-shader-backgrounds", "saas-landing-pages")));

        list.add(new TopicDef(
                "portfolio-agency-websites",
                "tag",
                "Design Studio, Creative Agency & Portfolio Website Prompts",
                "创意工作室与设计师作品集官网提示词",
                "90+ editorial design agency and personal portfolio website prompts with Swiss grid typography, case-study showcases & kinetic transitions.",
                "90+ 创意设计机构、建筑美学工作室与设计师个人作品集官网提示词，注重版式留白、案例陈列与转场节奏。",
                "Showcase creative work with gallery-grade typography, asymmetric editorial grids, and subtle scroll reveals.",
                "强调编辑级大字体排印、作品案例视觉冲击力与高级转场动效，适合独立工作室与自由创作者。",
                CAT_LANDING, Collections.singletonList(2128089761120288770L),
                Arrays.asList("3d-immersive-websites", "landing-page-prompts", "interactive-ui-components")));

        list.add(new TopicDef(
                "3d-immersive-websites",
                "tag",
                "3D WebGL & Immersive Storytelling Website Prompts",
                "3D 与沉浸式交互体验官网提示词",
                "75+ interactive 3D, WebGL & spatial storytelling website prompts built for product launches, studios, and flagship experiences.",
                "75+ 运用三维空间视效、视差滚动与 WebGL 交互叙事的沉浸式官网提示词合集。",
                "Combine spatial depth, interactive camera motion, and bold editorial framing to build unforgettable launch experiences.",
                "结合空间景深、滚动视差与高精度图形渲染，为品牌旗舰发布页和创意体验站提供直接可用的开发提示。",
                CAT_LANDING, Collections.singletonList(2128089763037085697L),
                Arrays.asList("glsl-shader-backgrounds", "portfolio-agency-websites", "landing-page-prompts")));

        list.add(new TopicDef(
                "ecommerce-fashion-websites",
                "tag",
                "Brand, Luxury & Fashion Ecommerce Website Prompts",
                "品牌消费品与时尚电商官网提示词",
                "30+ luxury brand, jewelry, automotive showroom & fashion ecommerce storefront UI prompts focused on product storytelling.",
                "30+ 珠宝、时尚美学、新能源汽车展厅与高端消费品牌电商官网前端设计提示词。",
                "Editorial lookbook layouts, full-bleed product photography framing, and refined micro-interactions for modern D2C brands.",
                "以大画幅视觉陈列、精致衬线字体与克制交互体验凸显品牌调性与商品质感。",
                CAT_LANDING, Collections.singletonList(2128089765000019970L),
                Arrays.asList("landing-page-prompts", "3d-immersive-websites", "portfolio-agency-websites")));

        list.add(new TopicDef(
                "bento-grid-sections",
                "tag",
                "Bento Grid & Product Feature Section Prompts",
                "Bento 网格与功能特性区块提示词",
                "30+ Bento feature grid, icon wall, alternating row & interactive comparison UI section prompts in React and Tailwind CSS.",
                "30+ Bento 网格、功能特性展示、图标生态墙与前后对比滑块网页区块提示词。",
                "Present complex product capabilities clearly using modular Bento grids, interactive previews, and balanced card proportions.",
                "采用苹果风与现代 SaaS 经典的 Bento 网格编排，高效呈现核心功能卖点与产品截图。",
                CAT_SECTIONS, Arrays.asList(2128089503459999745L, 2128089505380990977L),
                Arrays.asList("ui-section-prompts", "saas-landing-pages", "pricing-table-sections")));

        list.add(new TopicDef(
                "mobile-health-dashboards",
                "tag",
                "Mobile Fitness, Health & Home Screen UI Prompts",
                "移动端首页与健康运动看板 UI 提示词",
                "Curated mobile home screens, health & fitness activity trackers, daily rings and habit summary cards.",
                "精选移动端 App 首页概览、健康运动圆环看板与日常指标汇总卡片界面提示词。",
                "Clean mobile data cards, soft status rings, and scannable daily wellness summaries.",
                "专注清晰的数据环图、卡片层级与移动端高频查看体验。",
                CAT_MOBILE, Arrays.asList(2128089692019130370L, 2128089693914955778L),
                Arrays.asList("mobile-app-ui-prompts", "analytics-dashboard-ui")));

        list.add(new TopicDef(
                "faq-cta-sections",
                "tag",
                "FAQ Accordion & High-Converting CTA Section Prompts",
                "常见问答 FAQ 与行动号召 CTA 区块提示词",
                "25+ searchable FAQ accordions, sticky CTA bars, gradient banners & newsletter signup blocks to boost landing page conversion.",
                "25+ 可搜索问答手风琴、固定底部转化栏、渐变 CTA 横幅与邮箱订阅转化区块提示词。",
                "Eliminate buyer hesitation and capture signups with clean accordion FAQs and high-contrast conversion strips.",
                "用结构清晰的手风琴问答消除用户疑虑，并通过高对比度 CTA 区块稳步提升注册与购买转化。",
                CAT_SECTIONS, Arrays.asList(2128089517297008641L, 2128089519272525825L),
                Arrays.asList("ui-section-prompts", "pricing-table-sections", "saas-landing-pages")));

        list.add(new TopicDef(
                "social-proof-testimonials",
                "tag",
                "Customer Testimonials & Enterprise Logo Wall Prompts",
                "用户评价、推文墙与企业徽标墙区块提示词",
                "Testimonial carousels, masonry tweet walls, video review bento grids & grayscale customer logo bars.",
                "包含评价轮播、社交推文瀑布流墙、视频证言网格与企业客户徽标栏的社会认同区块提示词。",
                "Build immediate trust with balanced logo grids, quote spotlights, and continuous marquee customer proof.",
                "借助多样式客户评价墙与合作企业徽标展示，快速建立海外访客对产品的信任感。",
                CAT_SECTIONS, Arrays.asList(2128089509650792450L, 2128089511538229250L),
                Arrays.asList("ui-section-prompts", "bento-grid-sections", "saas-landing-pages")));

        list.add(new TopicDef(
                "navbar-footer-sections",
                "tag",
                "Navbar, Command Menu & SaaS Footer Prompts",
                "网站导航栏、超级菜单与页脚设计提示词",
                "Transparent hero navbars, floating glass pill headers, mega menus, Cmd+K palettes & multi-column SaaS footers.",
                "包含 Hero 透明导航、浮动胶囊导航、Cmd+K 命令面板、多列站点地图与状态页脚的前端设计规范。",
                "Structural navigation shells and clean SEO-friendly footers engineered for desktop and 390px mobile viewports.",
                "兼顾桌面端多列信息架构与移动端折叠抽屉体验的导航与页脚标准模式。",
                CAT_SECTIONS, Arrays.asList(2128089513484386305L, 2128089515334074369L),
                Arrays.asList("ui-section-prompts", "hero-section-prompts", "landing-page-prompts")));

        list.add(new TopicDef(
                "pricing-table-sections",
                "tag",
                "SaaS Pricing Page, Billing Toggle & Plan Card Prompts",
                "SaaS 价格方案、月年切换与对比表格提示词",
                "Classic 3-tier pricing cards, monthly/annual billing toggles, usage sliders, feature comparison tables & ring highlight cards.",
                "包含经典三档卡片、月付/年付切换、用量计费滑块、功能对比矩阵与免费/专业版对比的价格页区块提示词。",
                "Clarify tiers, anchor recommended plans cleanly, and remove checkout friction across desktop and mobile pricing views.",
                "清晰对比各档位权益、突出主推方案并支持移动优先堆叠，减少定价页决策摩擦。",
                CAT_SECTIONS, Collections.singletonList(2128089507318759425L),
                Arrays.asList("saas-landing-pages", "faq-cta-sections", "ui-section-prompts")));

        list.add(new TopicDef(
                "particle-dot-matrix-shaders",
                "tag",
                "Agent Dot-Matrix & Particle Field Shader Prompts",
                "AI 智能体点阵状态与粒子流场着色器提示词",
                "Breathing, listening, scanning, weaving & solving AI agent dot-matrix animations plus interactive WebGL particle backgrounds.",
                "包含 OwnAI 智能体思考、检索、求解、监听等多状态呼吸点阵与交互粒子背景的可运行着色器代码与提示词。",
                "Purpose-built to visualize AI agent thinking, searching, and executing states with minimal CPU overhead.",
                "专为展示 AI Agent 思考、检索、执行等实时状态而打磨的轻量级点阵与粒子流场动效。",
                CAT_SHADER, Collections.singletonList(2128089652089356289L),
                Arrays.asList("glsl-shader-backgrounds", "antigravity-ui-prompts", "ai-startup-landing-pages")));

        list.add(new TopicDef(
                "micro-interaction-buttons",
                "tag",
                "Morphing Buttons, Pill Tabs & Flowing Border Prompts",
                "变形按钮、流光边框与胶囊选项卡动效提示词",
                "Metallic brushed silver/rainbow buttons, eye-tracking cursor CTAs, plus-to-close morphs, flowing borders & sliding pill tabs.",
                "收集银色/彩虹金属按钮、流动渐变边框、怪趣眼神追踪按钮、变形菜单与滑动选项卡的高精细度交互源码。",
                "High-craft micro-interactions crafted with pure CSS/Tailwind and spring physics for flagship product CTAs.",
                "兼具触感按压反馈与高级金属光泽的微交互按钮集合，让核心转化按钮更具点击欲望。",
                CAT_INTERACTIVE, Arrays.asList(2128050423783260162L, 2128050424890556418L, 2128050425960103937L),
                Arrays.asList("interactive-ui-components", "hero-section-prompts", "cursor-ui-prompts")));

        list.add(new TopicDef(
                "auth-login-ui",
                "tag",
                "Login, Magic Link & Multi-Step Auth UI Prompts",
                "登录注册、魔法链接与鉴权向导界面提示词",
                "Split-screen brand sign-in, passwordless magic link cards, social OAuth-first forms & multi-step auth wizards.",
                "包含分屏品牌登录、无密码魔法链接、社交登录优先堆叠与多步骤注册向导的鉴权 UI 提示词。",
                "Ship welcoming, low-friction sign-in and onboarding flows that match modern developer SaaS aesthetics.",
                "涵盖多种主流登录注册布局模式与清晰表单反馈，助你快速上线高信任度的鉴权流程。",
                CAT_WEB_APP, Collections.singletonList(2128089599052382210L),
                Arrays.asList("web-app-dashboard-prompts", "analytics-dashboard-ui", "saas-landing-pages")));

        list.add(new TopicDef(
                "analytics-dashboard-ui",
                "tag",
                "KPI Analytics, Kanban & Multi-Pane Dashboard Prompts",
                "数据分析仪表盘、看板与多栏控制台提示词",
                "Time-series metric cards, Kanban boards, three-pane master-detail apps & portfolio observatory UI prompts.",
                "包括指标卡片+折线图、看板工作区、三栏主从布局与财富/运营脉冲监控面板的 Web 后台模板提示词。",
                "Legible charts, crisp data tables, and responsive panel shells designed for production B2B dashboards.",
                "围绕多维指标图表、空白占位态与三栏导航壳打造的清晰实用后台面板设计。",
                CAT_WEB_APP, Collections.singletonList(2128089593360711681L),
                Arrays.asList("web-app-dashboard-prompts", "auth-login-ui", "claude-code-ui-prompts")));

        list.add(new TopicDef(
                "hero-section-prompts",
                "tag",
                "Hero Section Prompts — Terminal, Split, Mesh & Video",
                "官网首屏 Hero 设计提示词（终端 / 分屏 / 渐变网格 / 视频）",
                "Developer terminal heroes, oversized typography heroes, animated gradient meshes, split-screen & full-bleed video hero prompts.",
                "涵盖开发者终端代码首屏、超大粗体排版、渐变网格背景、分屏布局与视频背景首屏的高辨识度 Hero 区块。",
                "Nail the first three seconds of visitor attention with proven above-the-fold hero compositions.",
                "决定访客前三秒留存的关键首屏架构集合，兼顾大标题层次与首屏 CTA 聚焦。",
                CAT_SECTIONS, Collections.singletonList(2128089501593534465L),
                Arrays.asList("ui-section-prompts", "landing-page-prompts", "saas-landing-pages")));

        ALL_TOPICS = Collections.unmodifiableList(list);
        Map<String, TopicDef> map = new LinkedHashMap<>();
        for (TopicDef topic : list) {
            map.put(topic.getSlug(), topic);
        }
        BY_SLUG = Collections.unmodifiableMap(map);
    }

    private SeoTopicCatalog() {
    }

    public static List<TopicDef> allTopics() {
        return ALL_TOPICS;
    }

    public static TopicDef bySlug(String slug) {
        return slug == null ? null : BY_SLUG.get(slug);
    }

    /**
     * Picks the best matching programmatic hub for a given prompt artwork so /prompts/:id
     * always emits clean bidirectional internal links back to /topics/:slug.
     */
    public static TopicDef findBestTopic(Long categoryId, Collection<Long> tagIds) {
        if (tagIds != null && !tagIds.isEmpty()) {
            for (TopicDef topic : ALL_TOPICS) {
                if (!topic.getTagIds().isEmpty() && topic.getTagIds().stream().anyMatch(tagIds::contains)) {
                    return topic;
                }
            }
        }
        if (categoryId != null) {
            for (TopicDef topic : ALL_TOPICS) {
                if (topic.getTagIds().isEmpty() && categoryId.equals(topic.getCategoryId())) {
                    return topic;
                }
            }
        }
        return BY_SLUG.get("codex-ui-prompts");
    }

    @Getter
    public static final class TopicDef {
        private final String slug;
        private final String group;
        private final String titleEn;
        private final String titleZh;
        private final String descriptionEn;
        private final String descriptionZh;
        private final String guideEn;
        private final String guideZh;
        private final Long categoryId;
        private final List<Long> tagIds;
        private final List<String> relatedSlugs;

        public TopicDef(
                String slug,
                String group,
                String titleEn,
                String titleZh,
                String descriptionEn,
                String descriptionZh,
                String guideEn,
                String guideZh,
                Long categoryId,
                Long tagId,
                List<String> relatedSlugs) {
            this(slug, group, titleEn, titleZh, descriptionEn, descriptionZh, guideEn, guideZh,
                    categoryId, tagId == null ? Collections.emptyList() : Collections.singletonList(tagId),
                    relatedSlugs);
        }

        public TopicDef(
                String slug,
                String group,
                String titleEn,
                String titleZh,
                String descriptionEn,
                String descriptionZh,
                String guideEn,
                String guideZh,
                Long categoryId,
                List<Long> tagIds,
                List<String> relatedSlugs) {
            this.slug = slug;
            this.group = group;
            this.titleEn = titleEn;
            this.titleZh = titleZh;
            this.descriptionEn = descriptionEn;
            this.descriptionZh = descriptionZh;
            this.guideEn = guideEn;
            this.guideZh = guideZh;
            this.categoryId = categoryId;
            this.tagIds = tagIds == null
                    ? Collections.emptyList()
                    : Collections.unmodifiableList(new ArrayList<>(tagIds));
            this.relatedSlugs = relatedSlugs == null
                    ? Collections.emptyList()
                    : Collections.unmodifiableList(relatedSlugs);
        }

        public Long getTagId() {
            return tagIds.isEmpty() ? null : tagIds.get(0);
        }

        public boolean matches(Long entryCategoryId, Set<Long> entryTagIds) {
            if ("agent".equals(group)) {
                return true;
            }
            if (!tagIds.isEmpty()) {
                return entryTagIds != null && tagIds.stream().anyMatch(entryTagIds::contains);
            }
            return categoryId != null && categoryId.equals(entryCategoryId);
        }
    }
}

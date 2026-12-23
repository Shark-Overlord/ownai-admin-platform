package com.yupi.springbootinit.mcp;

import java.util.List;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

/**
 * OwnAI 设计灵感库（免登录公开版）专用 MCP 工具集。
 * 仅暴露 4 个 100% 免费、完整可用、无任何付费墙截断的高价值设计与动效工具，
 * 挂载在独立的 /mcp/free/sse 端点，确保免授权场景下工具描述与实际产出 1:1 严格一致。
 */
@Component
public class OwnAiFreeDesignTools {

    private final OwnAiDesignTools delegate;

    public OwnAiFreeDesignTools(OwnAiDesignTools delegate) {
        this.delegate = delegate;
    }

    @Tool(description = "Fetch a free AI-ready Visual Reference + compact DESIGN.md spec (coverUrl screenshot, optional 60fps videoUrl, color/typography/layout/motion tokens, and strict anti-pattern guardrails) for Claude Code, Codex, Cursor, or Antigravity. Always display ![Title](coverUrl). | 获取免费视觉参考图与精炼 DESIGN.md 风格规范。")
    public OwnAiDesignTools.VisualReferenceMcpResult get_visual_reference_spec(
            @ToolParam(description = "Visual style, e.g.: minimalist dark, monochrome, glassmorphism, bento, shader, 极简暗黑", required = false) String style,
            @ToolParam(description = "Scenario, e.g.: SaaS landing page, dashboard, pricing, hero, mobile app", required = false) String scenario,
            @ToolParam(description = "Device target: website or app", required = false) String device,
            @ToolParam(description = "Keywords or artwork title (English or Chinese)", required = false) String keyword,
            @ToolParam(description = "Output locale: en-US or zh-CN", required = false) String locale) {
        return delegate.get_visual_reference_spec(style, scenario, device, keyword, locale);
    }

    @Tool(description = "Discover 5 curated UI visual references by scenario, device (app / website), and style (English or Chinese). Returns title, coverUrl screenshot, and summary. Always render ![Title](coverUrl); increment page + pass excludeTitles for a fresh batch. | 按业务场景、设备与视觉风格检索 5 个精选 UI 视觉参考作品。")
    public List<OwnAiDesignTools.ArtworkSearchResult> find_design_artworks(
            @ToolParam(description = "Scenario, e.g.: SaaS dashboard, landing page, ecommerce, chat, music, 电商, 官网", required = false) String scenario,
            @ToolParam(description = "Device: app (mobile) or website (web)", required = false) String device,
            @ToolParam(description = "Visual style: minimalist, dark, glassmorphism, shader, brutalist, 极简, 暗黑", required = false) String style,
            @ToolParam(description = "Free-text English or Chinese keywords", required = false) String keyword,
            @ToolParam(description = "Page/batch number (default 1; increment to 2, 3... for another batch)", required = false) Integer page,
            @ToolParam(description = "Comma-separated titles to exclude from repeat results", required = false) String excludeTitles,
            @ToolParam(description = "Max results, default 5, max 10", required = false) Integer limit) {
        return delegate.find_design_artworks(scenario, device, style, keyword, page, excludeTitles, limit);
    }

    @Tool(description = "Get UI design system tokens (colorPalette, typography, layout, motionTokens, and AI-ready Markdown System Prompt) in English or Chinese. | 获取完整的 UI 设计系统规范与全局设计语言 Tokens。")
    public OwnAiDesignTools.DesignSystemSpec get_design_system(
            @ToolParam(description = "Scenario, e.g.: SaaS, ecommerce, chat, mobile app", required = false) String scenario,
            @ToolParam(description = "Device: app or website", required = false) String device,
            @ToolParam(description = "Visual style, e.g.: minimalist, dark, editorial, glassmorphism", required = false) String style,
            @ToolParam(description = "Artwork title or keywords (English or Chinese)", required = false) String keyword) {
        return delegate.get_design_system(scenario, device, style, keyword);
    }

    @Tool(description = "Search production-ready UI motion & physical spring presets (Framer Motion, Tailwind CSS, CSS cubic-bezier) in English or Chinese. | 检索开箱即用的交互微动效与物理弹簧动画预设。")
    public List<OwnAiDesignTools.MotionPresetResult> find_motion_presets(
            @ToolParam(description = "Motion intent, e.g.: spring expand, tactile button press, staggered list reveal, bento card hover, drawer") String motionIntent,
            @ToolParam(description = "Tech stack: framer-motion, tailwind-css, css-bezier", required = false) String techStack,
            @ToolParam(description = "Device: app or website", required = false) String device) {
        return delegate.find_motion_presets(motionIntent, techStack, device);
    }

    @Tool(description = "Search free curated UI and visual generation prompt templates with coverUrl previews in English or Chinese. | 检索免费公开的高品质提示词模板与效果图。")
    public List<OwnAiDesignTools.PromptTemplateResult> find_prompts_for_creation(
            @ToolParam(description = "Visual style, e.g.: minimalist, dark tech, editorial, 3D", required = false) String visualStyle,
            @ToolParam(description = "Scenario, e.g.: landing hero, mobile app, poster", required = false) String scenario,
            @ToolParam(description = "Free-text English or Chinese keywords", required = false) String keyword,
            @ToolParam(description = "Target tool: frontend-ui, midjourney, flux, dall-e", required = false) String targetTool,
            @ToolParam(description = "Max results, default 5, max 20", required = false) Integer limit) {
        return delegate.find_prompts_for_creation(visualStyle, scenario, keyword, targetTool, limit);
    }
}

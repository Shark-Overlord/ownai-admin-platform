package com.yupi.springbootinit.seo;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;

/**
 * Deterministic English UI metadata helper for all OwnAI artworks.
 * Translates category/tag taxonomies, resolves curated 176-item CJK overrides and
 * rule-based fallback titles, and builds varied 125-155 char SEO summaries
 * tailored for OpenAI Codex, Google Antigravity, Claude Code, and Cursor.
 */
@Slf4j
public final class ArtworkEnglishSeoHelper {

    private static final Pattern CJK_PATTERN = Pattern.compile("[\\u4e00-\\u9fff]");
    private static final Pattern MULTI_SPACE = Pattern.compile("\\s+");
    private static final int MAX_TITLE_EN_LENGTH = 240;
    private static final int MAX_SUMMARY_EN_LENGTH = 160;

    private static final Map<String, String> TITLE_OVERRIDES = loadOverrides();

    private static final Map<String, String> CATEGORY_EN_MAP;
    private static final Map<String, String> TAG_EN_MAP;
    private static final Map<String, String> TERM_GLOSSARY;

    static {
        Map<String, String> categories = new LinkedHashMap<>();
        categories.put("官网落地页", "Landing Pages & Websites");
        categories.put("官网与落地页", "Landing Pages & Websites");
        categories.put("页面区块", "UI Sections & Blocks");
        categories.put("移动端 App", "Mobile App UI");
        categories.put("交互组件", "Interactive UI Components");
        categories.put("交互组件与动效", "Interactive UI Components");
        categories.put("Web 应用", "Web Apps & Dashboards");
        categories.put("Web 应用与后台", "Web Apps & Dashboards");
        categories.put("动态背景", "GLSL Shaders & Motion Backgrounds");
        categories.put("Shader 与动态背景", "GLSL Shaders & Motion Backgrounds");
        CATEGORY_EN_MAP = Collections.unmodifiableMap(categories);

        Map<String, String> tags = new LinkedHashMap<>();
        // 官网落地页 (current + legacy)
        tags.put("SaaS", "SaaS & Enterprise");
        tags.put("AI 产品", "AI & Deep Tech");
        tags.put("作品集", "Portfolio & Studio");
        tags.put("3D 交互", "3D & Immersive Web");
        tags.put("品牌电商", "Brand & Fashion Ecommerce");
        tags.put("活动营销", "Campaigns & Waitlists");
        tags.put("SaaS 与企业服务", "SaaS & Enterprise");
        tags.put("AI 与硬科技产品", "AI & Deep Tech");
        tags.put("作品集与创意机构", "Portfolio & Creative Agency");
        tags.put("3D 与沉浸式体验", "3D & Immersive Web");
        tags.put("品牌与时尚电商", "Brand & Fashion Ecommerce");
        tags.put("活动营销与等待名单", "Campaigns & Waitlists");
        // 页面区块 (current + legacy)
        tags.put("首屏", "Hero Sections");
        tags.put("功能特性", "Feature Sections");
        tags.put("Bento 网格", "Bento Grids");
        tags.put("价格方案", "Pricing Tables");
        tags.put("用户评价", "Testimonials");
        tags.put("徽标墙", "Logo Walls");
        tags.put("导航栏", "Navigation Bars");
        tags.put("页脚", "Footers");
        tags.put("常见问答", "FAQ Sections");
        tags.put("CTA", "CTA Sections");
        tags.put("数据指标", "Metrics & Stats");
        tags.put("内容区块", "Content Sections");
        tags.put("功能特性 / Bento", "Bento & Feature Grids");
        tags.put("常见问答与 CTA", "FAQ & CTA Sections");
        tags.put("内容与辅助区块", "Content & Utility Sections");
        tags.put("用户评价与徽标墙", "Testimonials & Logo Walls");
        tags.put("导航与页脚", "Navigation & Footers");
        tags.put("价格方案 Pricing", "Pricing Tables");
        tags.put("首屏 Hero", "Hero Sections");
        // 移动端 App (current + legacy)
        tags.put("首页", "Mobile Home Screens");
        tags.put("健康运动", "Health & Fitness");
        tags.put("生活服务", "Lifestyle & Commerce");
        tags.put("资讯流", "News Feeds");
        tags.put("AI 对话", "Mobile AI Chat");
        tags.put("地图探索", "Map Discovery");
        tags.put("活动日程", "Events & Schedules");
        tags.put("个人中心", "User Profiles");
        tags.put("引导页", "Mobile Onboarding");
        tags.put("首页与健康看板", "Mobile Home & Health Dashboards");
        tags.put("地图探索与活动日程", "Map Discovery & Event Schedules");
        tags.put("AI 助手与即时聊天", "Mobile AI Assistant & Chat");
        tags.put("个人中心与引导流", "Mobile Profile & Onboarding");
        tags.put("资讯流与内容详情", "News Feeds & Article Views");
        // 交互组件 (current + legacy)
        tags.put("按钮与菜单变形", "Morphing Buttons & Menus");
        tags.put("输入框与状态反馈", "Input & Status Feedback");
        tags.put("卡片与手风琴折叠", "Cards & Accordions");
        tags.put("弹窗与气泡浮层", "Modals, Popovers & Tooltips");
        tags.put("文字与数字动效", "Kinetic Text & Counters");
        tags.put("拖拽轮播与转场", "Draggable Carousels & Transitions");
        tags.put("按钮", "Buttons");
        tags.put("菜单", "Menus");
        tags.put("选项卡", "Tabs");
        tags.put("输入框", "Inputs");
        tags.put("状态反馈", "Status Feedback");
        tags.put("加载", "Loaders & Skeletons");
        tags.put("头像", "Avatars");
        tags.put("图表", "Micro Charts");
        tags.put("卡片", "Cards");
        tags.put("手风琴", "Accordions");
        tags.put("弹窗", "Modals");
        tags.put("气泡", "Tooltips & Popovers");
        tags.put("气泡提示", "Tooltips & Popovers");
        tags.put("文字", "Text Motion");
        tags.put("文字动效", "Text Motion");
        tags.put("数字", "Number Counters");
        tags.put("数字动效", "Number Counters");
        tags.put("轮播", "Carousels");
        tags.put("转场", "Transitions");
        // Web 应用 (current + legacy)
        tags.put("仪表盘", "Analytics Dashboards");
        tags.put("AI 工作台", "AI Workspaces");
        tags.put("监控面板", "Monitoring Consoles");
        tags.put("登录注册", "Auth & Sign-In");
        tags.put("新手引导", "Product Onboarding");
        tags.put("后台布局", "Admin Layouts");
        tags.put("登录注册与鉴权", "Auth, Sign-In & Onboarding");
        tags.put("数据仪表盘", "Analytics Dashboards");
        tags.put("AI 工作台与监控", "AI Workspaces & Monitoring");
        tags.put("新手引导 Onboarding", "Product Onboarding Flows");
        tags.put("后台布局与导航壳", "Admin Shells & Layouts");
        // 动态背景 (current + legacy)
        tags.put("点阵流场", "Dot-Matrix & Particle Fields");
        tags.put("光影脉冲", "Ambient Glow & Pulse");
        tags.put("流体极光", "Fluid & Aurora Shaders");
        tags.put("像素网格", "Pixel & Geometric Grids");
        tags.put("粒子与点阵流场", "Particle & Dot-Matrix Shaders");
        tags.put("光影与脉冲氛围", "Ambient Glow & Pulse Effects");
        tags.put("流体与极光着色器", "Fluid & Aurora Shaders");
        tags.put("几何网格与像素场", "Geometric Grids & Pixel Fields");
        TAG_EN_MAP = Collections.unmodifiableMap(tags);

        Map<String, String> glossary = new LinkedHashMap<>();
        glossary.put("玻璃拟态", "Glassmorphism");
        glossary.put("登录页", "Login Page UI");
        glossary.put("登录", "Sign-In");
        glossary.put("注册", "Sign-Up");
        glossary.put("仪表盘", "Analytics Dashboard");
        glossary.put("看板", "Dashboard");
        glossary.put("工作台", "AI Workspace");
        glossary.put("落地页", "Landing Page");
        glossary.put("官网", "Website");
        glossary.put("首屏", "Hero Section");
        glossary.put("价格方案", "Pricing Table");
        glossary.put("手风琴", "Accordion");
        glossary.put("导航栏", "Navigation Bar");
        glossary.put("导航", "Navigation");
        glossary.put("页脚", "Footer");
        glossary.put("弹窗", "Modal Dialog");
        glossary.put("轮播", "Carousel");
        glossary.put("按钮", "Button");
        glossary.put("卡片", "Card");
        glossary.put("动效", "Motion");
        glossary.put("暗黑", "Dark Mode");
        glossary.put("暗色", "Dark Mode");
        glossary.put("金融科技", "Fintech");
        glossary.put("点阵", "Dot Matrix");
        glossary.put("粒子", "Particle");
        glossary.put("着色器", "GLSL Shader");
        glossary.put("会员", "Pro");
        glossary.put("免费", "Free");
        glossary.put("前端", "Frontend");
        glossary.put("提示词", "UI Prompt");
        TERM_GLOSSARY = Collections.unmodifiableMap(glossary);
    }

    private ArtworkEnglishSeoHelper() {
    }

    private static Map<String, String> loadOverrides() {
        try (InputStream in = ArtworkEnglishSeoHelper.class.getResourceAsStream("/seo/artwork-en-overrides.json")) {
            if (in == null) {
                log.warn("Missing /seo/artwork-en-overrides.json on classpath");
                return Collections.emptyMap();
            }
            ObjectMapper mapper = new ObjectMapper();
            Map<String, String> loaded = mapper.readValue(in, new TypeReference<LinkedHashMap<String, String>>() {});
            return Collections.unmodifiableMap(loaded);
        } catch (Exception e) {
            log.warn("Failed to load artwork English overrides: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    public static Map<String, String> getTitleOverrides() {
        return TITLE_OVERRIDES;
    }

    public static boolean containsCjk(String value) {
        return value != null && CJK_PATTERN.matcher(value).find();
    }

    public static String translateCategoryName(String categoryName) {
        String trimmed = StringUtils.trimToNull(categoryName);
        if (trimmed == null) {
            return "Frontend UI";
        }
        String mapped = CATEGORY_EN_MAP.get(trimmed);
        if (mapped != null) {
            return mapped;
        }
        return containsCjk(trimmed) ? "Frontend UI" : trimmed;
    }

    public static String translateTagName(String tagName) {
        String trimmed = StringUtils.trimToNull(tagName);
        if (trimmed == null) {
            return null;
        }
        String mapped = TAG_EN_MAP.get(trimmed);
        if (mapped != null) {
            return mapped;
        }
        return containsCjk(trimmed) ? null : trimmed;
    }

    public static List<String> translateTagNames(List<String> tagNames) {
        if (tagNames == null || tagNames.isEmpty()) {
            return Collections.emptyList();
        }
        return tagNames.stream()
                .map(ArtworkEnglishSeoHelper::translateTagName)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
    }

    public static String resolveTitleEn(Long id, String rawTitle, String categoryName, String tagName) {
        if (id != null) {
            String override = TITLE_OVERRIDES.get(String.valueOf(id));
            if (StringUtils.isNotBlank(override)) {
                return clampText(override, MAX_TITLE_EN_LENGTH);
            }
        }
        String cleaned = cleanText(rawTitle);
        if (StringUtils.isBlank(cleaned)) {
            String enTopic = firstNonBlank(translateTagName(tagName), translateCategoryName(categoryName), "Frontend");
            return id != null ? enTopic + " UI Prompt #" + id : enTopic + " UI Prompt";
        }
        if (!containsCjk(cleaned)) {
            return clampText(cleaned, MAX_TITLE_EN_LENGTH);
        }
        // Preserve English lead in "Prefix · 中文说明" titles.
        int dotIdx = cleaned.indexOf('·');
        if (dotIdx > 0) {
            String prefix = cleanText(cleaned.substring(0, dotIdx));
            if (StringUtils.isNotBlank(prefix) && !containsCjk(prefix)) {
                String suffix = translateGlossaryWords(cleaned.substring(dotIdx + 1));
                if (StringUtils.isNotBlank(suffix)) {
                    return clampText(prefix + " — " + suffix, MAX_TITLE_EN_LENGTH);
                }
                String enTag = translateTagName(tagName);
                return clampText(enTag != null ? prefix + " — " + enTag + " UI" : prefix + " UI", MAX_TITLE_EN_LENGTH);
            }
        }
        String translated = translateGlossaryWords(cleaned);
        if (StringUtils.isNotBlank(translated)) {
            return clampText(translated, MAX_TITLE_EN_LENGTH);
        }
        String enTopic = firstNonBlank(translateTagName(tagName), translateCategoryName(categoryName), "Frontend");
        return clampText(id != null ? enTopic + " UI Reference #" + id : enTopic + " UI Reference", MAX_TITLE_EN_LENGTH);
    }

    public static String resolveSummaryEn(
            Long id,
            String titleEn,
            String categoryName,
            String tagName,
            boolean hasSourceCode,
            boolean isDeconstructed,
            boolean free) {
        String safeTitle = StringUtils.defaultIfBlank(cleanText(titleEn), "Frontend UI Reference");
        String enTopic = firstNonBlank(translateTagName(tagName), translateCategoryName(categoryName), "Frontend UI");
        String deliverable = hasSourceCode
                ? (isDeconstructed ? "source bundle & token breakdown" : "runnable React/Tailwind source")
                : (free ? "free copyable prompt & preview" : "structured UI prompt & preview");
        int variant = Math.floorMod(Long.hashCode(id == null ? 0L : id), 4);
        String candidate;
        switch (variant) {
            case 0:
                candidate = safeTitle + " (" + enTopic + ") with " + deliverable
                        + " — ready for Codex, Antigravity, Claude Code & Cursor.";
                break;
            case 1:
                candidate = "Production " + enTopic + " prompt for " + safeTitle + ": " + deliverable
                        + " tuned for Antigravity, Codex, Claude & Cursor.";
                break;
            case 2:
                candidate = safeTitle + " — " + enTopic + " UI spec featuring " + deliverable
                        + ", built for Claude Code, Codex, Antigravity & Cursor.";
                break;
            default:
                candidate = "Copy-ready " + enTopic + " prompt: " + safeTitle + " with " + deliverable
                        + " for Codex, Antigravity & Claude.";
                break;
        }
        return clampText(cleanText(candidate), MAX_SUMMARY_EN_LENGTH);
    }

    private static String translateGlossaryWords(String input) {
        if (StringUtils.isBlank(input)) {
            return null;
        }
        String working = input;
        List<String> matched = new java.util.ArrayList<>();
        for (Map.Entry<String, String> entry : TERM_GLOSSARY.entrySet()) {
            if (working.contains(entry.getKey())) {
                matched.add(entry.getValue());
                working = working.replace(entry.getKey(), " ");
            }
        }
        String asciiRemainder = cleanText(working.replaceAll("[^\\x20-\\x7E]", " "));
        if (matched.isEmpty() && StringUtils.isBlank(asciiRemainder)) {
            return null;
        }
        StringBuilder sb = new StringBuilder();
        if (StringUtils.isNotBlank(asciiRemainder)) {
            sb.append(asciiRemainder);
        }
        for (String term : matched) {
            if (sb.indexOf(term) < 0) {
                if (sb.length() > 0) {
                    sb.append(' ');
                }
                sb.append(term);
            }
        }
        String result = cleanText(sb.toString());
        return StringUtils.isBlank(result) || containsCjk(result) ? null : result;
    }

    private static String cleanText(String value) {
        if (value == null) {
            return "";
        }
        return MULTI_SPACE.matcher(value.trim()).replaceAll(" ");
    }

    private static String clampText(String value, int maxLen) {
        String cleaned = cleanText(value);
        if (cleaned.length() <= maxLen) {
            return cleaned;
        }
        int lastSpace = cleaned.lastIndexOf(' ', maxLen - 2);
        if (lastSpace > maxLen / 2) {
            return cleaned.substring(0, lastSpace) + "…";
        }
        return cleaned.substring(0, maxLen - 1) + "…";
    }

    private static String firstNonBlank(String... values) {
        for (String value : values) {
            if (StringUtils.isNotBlank(value)) {
                return value.trim();
            }
        }
        return "";
    }
}

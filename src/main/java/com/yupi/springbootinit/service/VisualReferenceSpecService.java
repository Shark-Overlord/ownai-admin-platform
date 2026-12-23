package com.yupi.springbootinit.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yupi.springbootinit.common.ErrorCode;
import com.yupi.springbootinit.constant.UserConstant;
import com.yupi.springbootinit.exception.BusinessException;
import com.yupi.springbootinit.exception.ThrowUtils;
import com.yupi.springbootinit.model.entity.Artwork;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.enums.ArtworkStatusEnum;
import com.yupi.springbootinit.model.vo.artwork.VisualReferenceSpecVO;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Generates compact, high-signal Visual Reference + DESIGN.md specs and multi-reference Style Board packs
 * optimized for multimodal AI coding tools (Claude Code, Codex, Cursor, Antigravity).
 */
@Service
@Slf4j
public class VisualReferenceSpecService {

    private static final int MAX_STYLE_BOARD_ITEMS = 4;

    private final ArtworkService artworkService;
    private final MemberDeliveryAuditService deliveryAuditService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    public VisualReferenceSpecService(ArtworkService artworkService,
            @Autowired(required = false) MemberDeliveryAuditService deliveryAuditService) {
        this.artworkService = artworkService;
        this.deliveryAuditService = deliveryAuditService;
    }

    /**
     * Generates a Visual Reference + DESIGN.md spec for a single published artwork.
     * Supports 2 free lifetime full exports for logged-in non-members on gated artworks.
     */
    public VisualReferenceSpecVO buildVisualReferenceSpec(Long artworkId, User loginUser,
            String locale, HttpServletRequest request) {
        ThrowUtils.throwIf(artworkId == null || artworkId <= 0, ErrorCode.PARAMS_ERROR, "Invalid artwork id");
        Artwork artwork = artworkService.getById(artworkId);
        ThrowUtils.throwIf(artwork == null || Integer.valueOf(1).equals(artwork.getIsDelete()),
                ErrorCode.NOT_FOUND_ERROR, "作品不存在");
        boolean isAdmin = loginUser != null && UserConstant.ADMIN_ROLE.equals(loginUser.getUserRole());
        ThrowUtils.throwIf(!isAdmin && !ArtworkStatusEnum.PUBLISHED.getValue().equals(artwork.getStatus()),
                ErrorCode.NO_AUTH_ERROR, "作品未发布");

        boolean isEn = isEnglishLocale(locale);
        boolean hasDirectAccess = isAdmin || artworkService.hasArtworkAccess(artworkId, loginUser);
        boolean usedTrial = false;
        boolean isFullAccess = hasDirectAccess;
        int trialLimit = deliveryAuditService != null ? deliveryAuditService.getFreeDesignSpecTrialLimit() : 2;
        int trialRemaining = loginUser == null
                ? trialLimit
                : (deliveryAuditService != null ? deliveryAuditService.getRemainingTrials(loginUser.getId()) : trialLimit);

        if (!hasDirectAccess && loginUser != null && deliveryAuditService != null) {
            boolean alreadyTrialedThis = deliveryAuditService.hasTrialForArtwork(loginUser.getId(), artworkId);
            if (alreadyTrialedThis) {
                isFullAccess = true;
                usedTrial = true;
                deliveryAuditService.checkAndRecord(loginUser, artworkId,
                        MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC_TRIAL, request, "repeat_trial_artwork");
                trialRemaining = deliveryAuditService.getRemainingTrials(loginUser.getId());
            } else if (trialRemaining > 0) {
                isFullAccess = true;
                usedTrial = true;
                deliveryAuditService.checkAndRecord(loginUser, artworkId,
                        MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC_TRIAL, request, "free_trial_unlock");
                trialRemaining = deliveryAuditService.getRemainingTrials(loginUser.getId());
            }
        } else if (hasDirectAccess && loginUser != null && deliveryAuditService != null && !isAdmin) {
            deliveryAuditService.checkAndRecord(loginUser, artworkId,
                    MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC, request, "");
        }

        return assembleSpec(artwork, isEn, isFullAccess, usedTrial, trialRemaining, trialLimit);
    }

    /**
     * Builds a lightweight visual reference spec for MCP usage without mutating free-trial counters.
     */
    public VisualReferenceSpecVO buildForMcp(Artwork artwork, boolean isMemberAuth, String locale) {
        boolean isEn = isEnglishLocale(locale);
        boolean isFree = artwork.getMemberOnly() == null || artwork.getMemberOnly() == 0;
        boolean isFullAccess = isMemberAuth || isFree;
        return assembleSpec(artwork, isEn, isFullAccess, false, 0, 0);
    }

    /**
     * Merges 1-4 selected visual references into one cohesive Style Board DESIGN.md specification.
     */
    public VisualReferenceSpecVO buildStyleBoardSpec(List<Long> rawIds, String projectGoal,
            User loginUser, String locale, HttpServletRequest request) {
        if (rawIds == null || rawIds.isEmpty()) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "请至少选择 1 个视觉参考作品");
        }
        Set<Long> uniqueIds = new LinkedHashSet<>();
        for (Long id : rawIds) {
            if (id != null && id > 0) {
                uniqueIds.add(id);
                if (uniqueIds.size() >= MAX_STYLE_BOARD_ITEMS) {
                    break;
                }
            }
        }
        if (uniqueIds.isEmpty()) {
            throw new BusinessException(ErrorCode.PARAMS_ERROR, "无效的作品 ID 列表");
        }

        boolean isEn = isEnglishLocale(locale);
        boolean isAdmin = loginUser != null && UserConstant.ADMIN_ROLE.equals(loginUser.getUserRole());
        List<Artwork> artworks = new ArrayList<>();
        boolean anyGated = false;
        boolean allDirectlyAccessible = true;

        for (Long id : uniqueIds) {
            Artwork aw = artworkService.getById(id);
            if (aw == null || Integer.valueOf(1).equals(aw.getIsDelete())) {
                continue;
            }
            if (!isAdmin && !ArtworkStatusEnum.PUBLISHED.getValue().equals(aw.getStatus())) {
                continue;
            }
            artworks.add(aw);
            if (Integer.valueOf(1).equals(aw.getMemberOnly())) {
                anyGated = true;
            }
            if (!isAdmin && !artworkService.hasArtworkAccess(id, loginUser)) {
                allDirectlyAccessible = false;
            }
        }

        if (artworks.isEmpty()) {
            throw new BusinessException(ErrorCode.NOT_FOUND_ERROR, "未找到可用的已发布作品");
        }

        int trialLimit = deliveryAuditService != null ? deliveryAuditService.getFreeDesignSpecTrialLimit() : 2;
        int trialRemaining = loginUser == null
                ? trialLimit
                : (deliveryAuditService != null ? deliveryAuditService.getRemainingTrials(loginUser.getId()) : trialLimit);
        boolean usedTrial = false;
        boolean isFullAccess = allDirectlyAccessible || !anyGated;

        String idListNote = "ids=" + artworks.stream().map(a -> String.valueOf(a.getId())).reduce((a, b) -> a + "," + b).orElse("");
        if (!isFullAccess && loginUser != null && deliveryAuditService != null && trialRemaining > 0) {
            isFullAccess = true;
            usedTrial = true;
            // Use null artworkId so each Style Board trial consumes 1 distinct trial credit via unique row id
            deliveryAuditService.checkAndRecord(loginUser, null,
                    MemberDeliveryAuditService.CHANNEL_DESIGN_SPEC_TRIAL, request, "style_board:" + idListNote);
            trialRemaining = deliveryAuditService.getRemainingTrials(loginUser.getId());
        } else if (isFullAccess && loginUser != null && deliveryAuditService != null && !isAdmin) {
            deliveryAuditService.checkAndRecord(loginUser, artworks.get(0).getId(),
                    MemberDeliveryAuditService.CHANNEL_STYLE_BOARD, request, idListNote);
        }

        return assembleStyleBoard(artworks, projectGoal, isEn, isFullAccess, usedTrial, trialRemaining, trialLimit);
    }

    private VisualReferenceSpecVO assembleSpec(Artwork artwork, boolean isEn, boolean isFullAccess,
            boolean usedTrial, int trialRemaining, int trialLimit) {
        ExtractedTokens tokens = extractTokens(artwork);
        String displayTitle = isEn
                ? StringUtils.defaultIfBlank(artwork.getTitleEn(), artwork.getTitle())
                : artwork.getTitle();
        String displaySummary = isEn
                ? StringUtils.defaultIfBlank(artwork.getSummaryEn(), artwork.getSummary())
                : artwork.getSummary();
        String device = resolveDevice(artwork.getDeviceFrame());

        StringBuilder md = new StringBuilder();
        md.append("# DESIGN.md — ").append(StringUtils.defaultIfBlank(displayTitle, "OwnAI Visual Reference")).append("\n\n");
        if (StringUtils.isNotBlank(artwork.getCoverUrl())) {
            md.append("![Visual Reference](").append(artwork.getCoverUrl()).append(")\n\n");
        }
        if (StringUtils.isNotBlank(artwork.getVideoUrl())) {
            md.append("- **Motion Reference Video**: ").append(artwork.getVideoUrl()).append("\n");
        }
        md.append("- **Source**: https://ownai.icu/prompts/").append(artwork.getId()).append("\n");
        md.append("- **Target Surface**: ").append("app".equals(device) ? "Mobile App (390px viewport)" : "Responsive Web (1440px desktop + 390px mobile)").append("\n");
        if (StringUtils.isNotBlank(displaySummary)) {
            md.append("- **Visual Direction**: ").append(displaySummary.trim()).append("\n");
        }

        md.append("\n## Color Palette & Surface Tokens\n");
        tokens.colors.forEach((k, v) -> md.append("- `").append(k).append("`: `").append(v).append("`\n"));

        md.append("\n## Typography & Layout Rhythm\n");
        md.append("- **Typography**: ").append(tokens.typography).append("\n");
        md.append("- **Layout**: ").append(tokens.layout).append("\n");

        if (!tokens.motions.isEmpty()) {
            md.append("\n## Motion & Interaction Curves\n");
            for (String m : tokens.motions) {
                md.append("- ").append(m).append("\n");
            }
        }

        md.append("\n## Guardrails (Strict Anti-Patterns)\n");
        if (isEn) {
            md.append("- Match the exact restraint, spacing ratio, contrast, and typography scale of the visual reference above.\n");
            md.append("- Do NOT inject unsolicited neon cyan/violet gradients, glowing borders, filler eyebrow pills, or pulsing dots.\n");
            md.append("- Do NOT add unrequested mouse-follow camera sway to shaders or background layers.\n");
        } else {
            md.append("- 严格遵循上方视觉参考图的克制配色、留白比例、字号层级与边框质感。\n");
            md.append("- 严禁擅自添加高饱和荧光色、蓝紫/紫粉渐变、霓虹发光边框、无意义胶囊标签或装饰小圆点。\n");
            md.append("- 若包含动态背景/Shader，严禁擅自增加鼠标跟随左右摆动。\n");
        }

        if (isFullAccess) {
            String fullNotes = StringUtils.firstNonBlank(artwork.getDeconstructedPrompt(), artwork.getPromptContent());
            if (StringUtils.isNotBlank(fullNotes)) {
                md.append("\n## Detailed Aesthetic & Layout Notes\n");
                md.append(trimToMax(fullNotes.trim(), 2400)).append("\n");
            }
            md.append("\n## Ready-to-Use AI Instruction\n");
            if (isEn) {
                md.append("Use the visual reference image and tokens in this `DESIGN.md` as the strict aesthetic anchor. ")
                        .append("Adapt the layout and content cleanly to my project requirements without altering the color restraint, spacing rhythm, or interaction feel.\n");
            } else {
                md.append("请以上述视觉参考图和本 `DESIGN.md` 中的色值、排版、留白与动效规范为严格审美锚点，")
                        .append("结合我的具体业务内容生成界面，保持同等级别的克制视觉质感，不要擅自加花哨装饰。\n");
            }
        } else {
            md.append("\n## Full Spec Locked\n");
            if (isEn) {
                md.append("> Sign in to claim **2 free full DESIGN.md exports**, or unlock all 940+ curated visual references at https://ownai.icu/pricing\n");
            } else {
                md.append("> 登录后可享 **2 次免费完整 DESIGN.md 导出体验**，或前往 https://ownai.icu/pricing 解锁全站 940+ 视觉参考完整规范。\n");
            }
        }

        VisualReferenceSpecVO vo = new VisualReferenceSpecVO();
        vo.setArtworkId(String.valueOf(artwork.getId()));
        vo.setTitle(artwork.getTitle());
        vo.setTitleEn(artwork.getTitleEn());
        vo.setDevice(device);
        vo.setCoverUrl(artwork.getCoverUrl());
        vo.setVideoUrl(artwork.getVideoUrl());
        vo.setDesignMd(md.toString());
        vo.setColorTokens(tokens.colors);
        vo.setTypography(tokens.typography);
        vo.setLayout(tokens.layout);
        vo.setMotionTokens(tokens.motions);
        vo.setIsFullAccess(isFullAccess);
        vo.setUsedTrial(usedTrial);
        vo.setTrialRemaining(trialRemaining);
        vo.setTrialLimit(trialLimit);
        vo.getIncludedArtworkIds().add(String.valueOf(artwork.getId()));
        return vo;
    }

    private VisualReferenceSpecVO assembleStyleBoard(List<Artwork> artworks, String projectGoal, boolean isEn,
            boolean isFullAccess, boolean usedTrial, int trialRemaining, int trialLimit) {
        Artwork primary = artworks.get(0);
        ExtractedTokens primaryTokens = extractTokens(primary);
        List<String> mergedMotions = new ArrayList<>(primaryTokens.motions);
        for (int i = 1; i < artworks.size(); i++) {
            ExtractedTokens extra = extractTokens(artworks.get(i));
            for (String m : extra.motions) {
                if (!mergedMotions.contains(m) && mergedMotions.size() < 6) {
                    mergedMotions.add(m);
                }
            }
        }

        StringBuilder md = new StringBuilder();
        md.append("# DESIGN.md — OwnAI Style Board (").append(artworks.size()).append(" Visual References)\n\n");
        if (StringUtils.isNotBlank(projectGoal)) {
            md.append("- **Project Goal**: ").append(trimToMax(projectGoal.trim(), 300)).append("\n");
        }
        md.append("- **Composition Strategy**: ")
                .append(isEn
                        ? "Use Reference #1 as the primary color/typography anchor; borrow layout/motion/surface details from subsequent references without mixing conflicting palettes."
                        : "以参考 #1 作为主色板与字体层级锚点，从后续参考中吸收版式结构、背景氛围或微交互手感，避免混用冲突配色。")
                .append("\n\n");

        md.append("## Visual Reference Board\n");
        for (int i = 0; i < artworks.size(); i++) {
            Artwork aw = artworks.get(i);
            String t = isEn ? StringUtils.defaultIfBlank(aw.getTitleEn(), aw.getTitle()) : aw.getTitle();
            String s = isEn ? StringUtils.defaultIfBlank(aw.getSummaryEn(), aw.getSummary()) : aw.getSummary();
            md.append("### ").append(i + 1).append(". ").append(StringUtils.defaultIfBlank(t, "Reference #" + (i + 1))).append("\n");
            if (StringUtils.isNotBlank(aw.getCoverUrl())) {
                md.append("![Ref ").append(i + 1).append("](").append(aw.getCoverUrl()).append(")\n");
            }
            if (StringUtils.isNotBlank(aw.getVideoUrl())) {
                md.append("- Motion Preview: ").append(aw.getVideoUrl()).append("\n");
            }
            if (StringUtils.isNotBlank(s)) {
                md.append("- Direction: ").append(s.trim()).append("\n");
            }
            if (isFullAccess) {
                String notes = StringUtils.firstNonBlank(aw.getDeconstructedPrompt(), aw.getPromptContent());
                if (StringUtils.isNotBlank(notes)) {
                    md.append("- Key Notes: ").append(trimToMax(notes.replaceAll("\\s+", " ").trim(), 480)).append("\n");
                }
            }
            md.append("\n");
        }

        md.append("## Unified Design Tokens (Anchored to Ref #1)\n");
        primaryTokens.colors.forEach((k, v) -> md.append("- `").append(k).append("`: `").append(v).append("`\n"));
        md.append("- **Typography**: ").append(primaryTokens.typography).append("\n");
        md.append("- **Layout**: ").append(primaryTokens.layout).append("\n");
        if (!mergedMotions.isEmpty()) {
            md.append("\n## Motion & Tactile Curves\n");
            for (String m : mergedMotions) {
                md.append("- ").append(m).append("\n");
            }
        }

        md.append("\n## Conflict-Resolution & Anti-Pattern Guardrails\n");
        if (isEn) {
            md.append("- Keep ONE cohesive palette (anchored on Ref #1) across all sections.\n");
            md.append("- Never add unsolicited neon blue/purple gradients, glowing borders, decorative status dots, or unrequested mouse-follow shader sway.\n");
        } else {
            md.append("- 全页统一采用参考 #1 的主色系与明暗对比，不要把多张参考图的配色硬拼。\n");
            md.append("- 严禁擅自加入荧光蓝紫渐变、霓虹发光边框、胶囊装饰圆点或未要求的鼠标跟随 Shader 摆动。\n");
        }

        if (!isFullAccess) {
            md.append("\n> ").append(isEn
                    ? "Sign in (2 free full exports) or unlock a pass at https://ownai.icu/pricing to include detailed prompt notes for member-only items.\n"
                    : "登录后可享 2 次免费完整导出，或前往 https://ownai.icu/pricing 开通会员以附带会员作品的完整解构笔记。\n");
        }

        VisualReferenceSpecVO vo = new VisualReferenceSpecVO();
        vo.setArtworkId(String.valueOf(primary.getId()));
        vo.setTitle(primary.getTitle());
        vo.setTitleEn(primary.getTitleEn());
        vo.setDevice(resolveDevice(primary.getDeviceFrame()));
        vo.setCoverUrl(primary.getCoverUrl());
        vo.setVideoUrl(primary.getVideoUrl());
        vo.setDesignMd(md.toString());
        vo.setColorTokens(primaryTokens.colors);
        vo.setTypography(primaryTokens.typography);
        vo.setLayout(primaryTokens.layout);
        vo.setMotionTokens(mergedMotions);
        vo.setIsFullAccess(isFullAccess);
        vo.setUsedTrial(usedTrial);
        vo.setTrialRemaining(trialRemaining);
        vo.setTrialLimit(trialLimit);
        for (Artwork aw : artworks) {
            vo.getIncludedArtworkIds().add(String.valueOf(aw.getId()));
        }
        return vo;
    }

    private ExtractedTokens extractTokens(Artwork artwork) {
        Map<String, String> colors = new LinkedHashMap<>();
        List<String> motions = new ArrayList<>();
        String typography = "Inter, -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; Display 32-48px SemiBold (-0.03em); Body 14-15px Regular (1.6)";
        String layout = "Max-width 1280px; 1px hairline border; Card radius 14-18px; Generous negative space";

        if (StringUtils.isNotBlank(artwork.getPromptData())) {
            try {
                JsonNode root = objectMapper.readTree(artwork.getPromptData());
                JsonNode colorsNode = root.path("colors");
                if (colorsNode.isObject()) {
                    colorsNode.fieldNames().forEachRemaining(fn -> {
                        String val = colorsNode.path(fn).asText();
                        if (StringUtils.isNotBlank(val)) {
                            colors.put(fn, val);
                        }
                    });
                }
                if (root.hasNonNull("typography")) {
                    typography = root.path("typography").isTextual()
                            ? root.path("typography").asText()
                            : root.path("typography").toString();
                }
                if (root.hasNonNull("layout")) {
                    layout = root.path("layout").isTextual()
                            ? root.path("layout").asText()
                            : root.path("layout").toString();
                }
                JsonNode motionsNode = root.path("motions");
                if (motionsNode.isArray()) {
                    for (JsonNode m : motionsNode) {
                        String label = m.path("label").asText();
                        String token = m.path("token").asText();
                        if (StringUtils.isNotBlank(label) || StringUtils.isNotBlank(token)) {
                            motions.add((StringUtils.isNotBlank(label) ? "**" + label + "**: " : "") + "`" + token + "`");
                        }
                    }
                }
            } catch (Exception ignored) {
                // fallback below
            }
        }

        if (colors.isEmpty()) {
            String hint = (StringUtils.defaultString(artwork.getTitle()) + " "
                    + StringUtils.defaultString(artwork.getTitleEn()) + " "
                    + StringUtils.defaultString(artwork.getSummary()) + " "
                    + StringUtils.defaultString(artwork.getSummaryEn())).toLowerCase(Locale.ROOT);
            boolean isDark = hint.contains("dark") || hint.contains("暗黑") || hint.contains("深色")
                    || hint.contains("shader") || hint.contains("夜间") || hint.contains("黑");
            if (isDark) {
                colors.put("background", "#0A0A0B");
                colors.put("surface", "#131316");
                colors.put("border", "rgba(255, 255, 255, 0.09)");
                colors.put("textPrimary", "#F4F4F5");
                colors.put("textSecondary", "#A1A1AA");
                colors.put("accent", "#FAFAFA");
            } else {
                colors.put("background", "#FAFAFA");
                colors.put("surface", "#FFFFFF");
                colors.put("border", "rgba(9, 9, 11, 0.08)");
                colors.put("textPrimary", "#09090B");
                colors.put("textSecondary", "#71717A");
                colors.put("accent", "#18181B");
            }
        }
        if (motions.isEmpty()) {
            motions.add("**Natural Reveal**: `cubic-bezier(0.22, 1, 0.36, 1) 240ms`");
            motions.add("**Tactile Press**: `type: 'spring', stiffness: 460, damping: 30, active:scale-[0.98]`");
        }
        return new ExtractedTokens(colors, typography, layout, motions);
    }

    private boolean isEnglishLocale(String locale) {
        return StringUtils.isNotBlank(locale) && locale.trim().toLowerCase(Locale.ROOT).startsWith("en");
    }

    private String resolveDevice(String deviceFrame) {
        String raw = StringUtils.defaultString(deviceFrame).trim().toLowerCase(Locale.ROOT);
        if (raw.contains("app") || raw.contains("iphone") || raw.contains("mobile")) {
            return "app";
        }
        return "website";
    }

    private String trimToMax(String text, int maxLen) {
        if (text == null || text.length() <= maxLen) {
            return text;
        }
        return text.substring(0, maxLen) + "\n...(truncated)";
    }

    private static class ExtractedTokens {
        final Map<String, String> colors;
        final String typography;
        final String layout;
        final List<String> motions;

        ExtractedTokens(Map<String, String> colors, String typography, String layout, List<String> motions) {
            this.colors = colors;
            this.typography = typography;
            this.layout = layout;
            this.motions = motions;
        }
    }
}

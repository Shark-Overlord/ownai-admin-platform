package com.yupi.springbootinit.seo;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Arrays;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ArtworkEnglishSeoHelperTest {

    @Test
    void curated176OverridesContainNoCjkAndCoverKnownEntries() {
        Map<String, String> overrides = ArtworkEnglishSeoHelper.getTitleOverrides();
        assertEquals(176, overrides.size(), "Expected all 176 CJK artwork titles to be mapped");
        overrides.forEach((id, titleEn) -> {
            assertNotNull(titleEn);
            assertFalse(titleEn.trim().isEmpty(), "Empty titleEn for " + id);
            assertFalse(ArtworkEnglishSeoHelper.containsCjk(titleEn), "CJK left in " + id + ": " + titleEn);
        });
        assertEquals("OwnAI Agent Thinking Breathing Dot-Matrix Shader",
                overrides.get("2090079396080164866"));
        assertEquals("Sticky Bottom Conversion CTA Bar",
                overrides.get("2077766708822093825"));
    }

    @Test
    void resolveTitleAndSummaryHandleUnknownCjkAndAsciiTitlesCleanly() {
        String cjkFallback = ArtworkEnglishSeoHelper.resolveTitleEn(999L, "玻璃拟态登录页", "Web 应用与后台", "登录注册与鉴权");
        assertFalse(ArtworkEnglishSeoHelper.containsCjk(cjkFallback));
        assertTrue(cjkFallback.contains("Glassmorphism"));

        String asciiKeep = ArtworkEnglishSeoHelper.resolveTitleEn(888L, "Halftone FAQ", "页面区块", "常见问答与 CTA");
        assertEquals("Halftone FAQ", asciiKeep);

        String summaryEn = ArtworkEnglishSeoHelper.resolveSummaryEn(
                888L, asciiKeep, "页面区块", "常见问答与 CTA", true, true, false);
        assertTrue(summaryEn.length() >= 80 && summaryEn.length() <= 160, "Unexpected length: " + summaryEn.length());
        assertTrue(summaryEn.contains("Codex"));
        assertTrue(summaryEn.contains("Antigravity"));
        assertTrue(summaryEn.contains("Claude"));
    }

    @Test
    void topicCatalogHas26HubsWithExpectedSlugs() {
        assertEquals(26, SeoTopicCatalog.allTopics().size());
        assertNotNull(SeoTopicCatalog.bySlug("codex-ui-prompts"));
        assertNotNull(SeoTopicCatalog.bySlug("antigravity-ui-prompts"));
        assertNotNull(SeoTopicCatalog.bySlug("claude-code-ui-prompts"));
        assertNotNull(SeoTopicCatalog.bySlug("saas-landing-pages"));
    }
}

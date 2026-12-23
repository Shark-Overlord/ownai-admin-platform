package com.yupi.springbootinit.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

import com.yupi.springbootinit.model.entity.Artwork;
import com.yupi.springbootinit.model.entity.User;
import com.yupi.springbootinit.model.vo.artwork.VisualReferenceSpecVO;
import java.util.Arrays;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletRequest;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class VisualReferenceSpecServiceTest {

    @Mock
    private ArtworkService artworkService;

    private MemberDeliveryAuditService auditService;
    private VisualReferenceSpecService specService;

    private Artwork gatedOne;
    private Artwork gatedTwo;
    private Artwork gatedThree;

    @BeforeEach
    void setUp() {
        JdbcTemplate db = new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE",
                "sa", ""));
        db.execute("CREATE TABLE member_delivery_log ("
                + "id BIGINT PRIMARY KEY, userId BIGINT NOT NULL, artworkId BIGINT NULL, "
                + "channel VARCHAR(32) NOT NULL, clientIp VARCHAR(64) NOT NULL DEFAULT '', "
                + "countryName VARCHAR(64) NOT NULL DEFAULT '未知', userAgent VARCHAR(255) NOT NULL DEFAULT '', "
                + "blocked TINYINT NOT NULL DEFAULT 0, detailNote VARCHAR(255) NOT NULL DEFAULT '', "
                + "createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        auditService = new MemberDeliveryAuditService(db);
        specService = new VisualReferenceSpecService(artworkService, auditService);

        gatedOne = createArtwork(10L, "极简暗黑定价页", "Minimal Dark Pricing", 1, "Strict monochrome dark card layout");
        gatedTwo = createArtwork(20L, "单色流光 Shader 背景", "Monochrome Fluid Shader", 1, "Subtle WebGL monochrome flow");
        gatedThree = createArtwork(30L, "触觉弹簧按钮组", "Tactile Spring Buttons", 1, "Spring button micro-interaction");

        when(artworkService.getById(10L)).thenReturn(gatedOne);
        when(artworkService.getById(20L)).thenReturn(gatedTwo);
        when(artworkService.getById(30L)).thenReturn(gatedThree);
    }

    private Artwork createArtwork(Long id, String title, String titleEn, int memberOnly, String prompt) {
        Artwork aw = new Artwork();
        aw.setId(id);
        aw.setTitle(title);
        aw.setTitleEn(titleEn);
        aw.setSummary("克制高级视觉参考");
        aw.setSummaryEn("Restrained monochrome visual reference");
        aw.setCoverUrl("https://cdn.ownai.icu/cover-" + id + ".png");
        aw.setVideoUrl("https://cdn.ownai.icu/demo-" + id + ".mp4");
        aw.setStatus(1);
        aw.setIsDelete(0);
        aw.setMemberOnly(memberOnly);
        aw.setDeviceFrame("website");
        aw.setPromptContent(prompt);
        return aw;
    }

    @Test
    void shouldGrantTwoFreeTrialsForLoggedInNonMembersAndLockThird() {
        User normalUser = new User();
        normalUser.setId(500L);
        normalUser.setUserRole("user");
        when(artworkService.hasArtworkAccess(10L, normalUser)).thenReturn(false);
        when(artworkService.hasArtworkAccess(20L, normalUser)).thenReturn(false);
        when(artworkService.hasArtworkAccess(30L, normalUser)).thenReturn(false);

        MockHttpServletRequest req = new MockHttpServletRequest();

        // Trial #1
        VisualReferenceSpecVO first = specService.buildVisualReferenceSpec(10L, normalUser, "en-US", req);
        assertTrue(Boolean.TRUE.equals(first.getIsFullAccess()));
        assertTrue(Boolean.TRUE.equals(first.getUsedTrial()));
        assertEquals(1, first.getTrialRemaining());
        assertTrue(first.getDesignMd().contains("Strict monochrome dark card layout"));
        assertTrue(first.getDesignMd().contains("![Visual Reference](https://cdn.ownai.icu/cover-10.png)"));

        // Re-fetching artwork #10 stays free and does NOT consume trial #2
        VisualReferenceSpecVO repeatFirst = specService.buildVisualReferenceSpec(10L, normalUser, "en-US", req);
        assertTrue(Boolean.TRUE.equals(repeatFirst.getIsFullAccess()));
        assertEquals(1, repeatFirst.getTrialRemaining());

        // Trial #2
        VisualReferenceSpecVO second = specService.buildVisualReferenceSpec(20L, normalUser, "zh-CN", req);
        assertTrue(Boolean.TRUE.equals(second.getIsFullAccess()));
        assertEquals(0, second.getTrialRemaining());

        // 3rd distinct gated artwork is preview-only
        VisualReferenceSpecVO third = specService.buildVisualReferenceSpec(30L, normalUser, "en-US", req);
        assertFalse(Boolean.TRUE.equals(third.getIsFullAccess()));
        assertFalse(third.getDesignMd().contains("Spring button micro-interaction"));
        assertTrue(third.getDesignMd().contains("Full Spec Locked"));
    }

    @Test
    void shouldMergeMultipleVisualReferencesIntoStyleBoardSpec() {
        User member = new User();
        member.setId(600L);
        member.setUserRole("user");
        when(artworkService.hasArtworkAccess(10L, member)).thenReturn(true);
        when(artworkService.hasArtworkAccess(20L, member)).thenReturn(true);

        VisualReferenceSpecVO board = specService.buildStyleBoardSpec(
                Arrays.asList(10L, 20L), "Build an AI design tool landing page", member, "en-US", new MockHttpServletRequest());

        assertTrue(Boolean.TRUE.equals(board.getIsFullAccess()));
        assertEquals(2, board.getIncludedArtworkIds().size());
        assertTrue(board.getDesignMd().contains("OwnAI Style Board (2 Visual References)"));
        assertTrue(board.getDesignMd().contains("Build an AI design tool landing page"));
        assertTrue(board.getDesignMd().contains("Minimal Dark Pricing"));
        assertTrue(board.getDesignMd().contains("Monochrome Fluid Shader"));
        assertTrue(board.getDesignMd().contains("Conflict-Resolution & Anti-Pattern Guardrails"));
    }

    @Test
    void styleBoardTrialCannotBypassQuotaByReusingAlreadyTrialedFirstArtwork() {
        User normalUser = new User();
        normalUser.setId(700L);
        normalUser.setUserRole("user");
        when(artworkService.hasArtworkAccess(10L, normalUser)).thenReturn(false);
        when(artworkService.hasArtworkAccess(20L, normalUser)).thenReturn(false);
        when(artworkService.hasArtworkAccess(30L, normalUser)).thenReturn(false);

        MockHttpServletRequest req = new MockHttpServletRequest();

        // Trial #1 on artwork 10
        VisualReferenceSpecVO single = specService.buildVisualReferenceSpec(10L, normalUser, "en-US", req);
        assertEquals(1, single.getTrialRemaining());

        // Style board putting artwork 10 first MUST still consume Trial #2
        VisualReferenceSpecVO boardTrial = specService.buildStyleBoardSpec(
                Arrays.asList(10L, 20L), "SaaS home", normalUser, "en-US", req);
        assertTrue(Boolean.TRUE.equals(boardTrial.getIsFullAccess()));
        assertTrue(Boolean.TRUE.equals(boardTrial.getUsedTrial()));
        assertEquals(0, boardTrial.getTrialRemaining());

        // Next style board with artwork 10 first MUST be preview-only (quota exhausted)
        VisualReferenceSpecVO exhausted = specService.buildStyleBoardSpec(
                Arrays.asList(10L, 30L), "Another page", normalUser, "en-US", req);
        assertFalse(Boolean.TRUE.equals(exhausted.getIsFullAccess()));
        assertEquals(0, exhausted.getTrialRemaining());
    }
}

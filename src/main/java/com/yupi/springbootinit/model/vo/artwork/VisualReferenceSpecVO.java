package com.yupi.springbootinit.model.vo.artwork;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.Data;

/**
 * Compact AI-ready Visual Reference + DESIGN.md specification payload.
 */
@Data
public class VisualReferenceSpecVO implements Serializable {

    private String artworkId;

    private String title;

    private String titleEn;

    private String device;

    private String coverUrl;

    private String videoUrl;

    private String designMd;

    private Map<String, String> colorTokens = new LinkedHashMap<>();

    private String typography;

    private String layout;

    private List<String> motionTokens = new ArrayList<>();

    private Boolean isFullAccess;

    private Boolean usedTrial;

    private Integer trialRemaining;

    private Integer trialLimit;

    private List<String> includedArtworkIds = new ArrayList<>();

    private static final long serialVersionUID = 1L;
}

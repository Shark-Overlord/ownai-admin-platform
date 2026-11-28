package com.yupi.springbootinit.model.vo.artwork;

import com.yupi.springbootinit.model.vo.CategoryVO;
import com.yupi.springbootinit.model.vo.TagVO;
import java.io.Serializable;
import java.util.List;
import lombok.Data;

/**
 * Frontend artwork list item. Keep list responses lightweight; use the detail API for full data.
 */
@Data
public class ArtworkListVO implements Serializable {

    private Long id;

    private String title;

    private String titleEn;

    private String summaryEn;

    private String categoryNameEn;

    private List<String> tagNamesEn;

    private String coverUrl;

    private String videoUrl;

    private CategoryVO category;

    private List<TagVO> tagList;

    private Integer imageWidth;

    private Integer imageHeight;

    private Double imageAspectRatio;

    /**
     * Whether the artwork is exclusive to members: 0 = no, 1 = yes.
     */
    private Integer memberOnly;

    /**
     * Whether the current user can access this artwork.
     */
    private Boolean canAccess;

    private Boolean permanentlyUnlocked;

    private Integer pointsPrice;

    private Boolean favorited;

    private Integer favoriteCount;

    /**
     * Whether a downloadable source package exists. The real COS URL is never exposed here.
     */
    private Boolean hasSourceCode;

    /** Whether a published deep-deconstruction workspace is available. */
    private Boolean isDeconstructed;

    private static final long serialVersionUID = 1L;
}

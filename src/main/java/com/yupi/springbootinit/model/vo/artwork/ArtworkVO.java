package com.yupi.springbootinit.model.vo.artwork;

import com.yupi.springbootinit.model.vo.CategoryVO;
import com.yupi.springbootinit.model.vo.NativeDraftAwareVO;
import com.yupi.springbootinit.model.vo.TagVO;
import java.io.Serializable;
import java.math.BigDecimal;
import java.util.Date;
import java.util.List;
import lombok.Data;

@Data
public class ArtworkVO implements Serializable, NativeDraftAwareVO {

    private Long id;

    private String title;

    private String titleEn;

    private String summary;

    private String summaryEn;

    private String categoryNameEn;

    private List<String> tagNamesEn;

    private String description;

    private String coverUrl;

    private String videoUrl;

    private Integer imageWidth;

    private Integer imageHeight;

    private Double imageAspectRatio;

    private String promptContent;

    private Long categoryId;

    private BigDecimal cashPrice;

    private Integer pointsPrice;

    private Integer memberOnly;

    private Integer status;

    /** Published row has a replacement draft waiting in this module. */
    private Boolean hasUnpublishedChanges;

    private Long unpublishedDraftId;

    /** This row is the replacement draft for an already-published row. */
    private Long replacesResourceId;

    private Integer viewCount;

    private Integer sort;

    private CategoryVO category;

    private List<TagVO> tagList;

    private Boolean canAccessPrompt;

    private Boolean permanentlyUnlocked;

    private Boolean favorited;

    private Integer favoriteCount;

    private String htmlUrl;

    /**
     * Source ZIP URL is only exposed by administrator-facing artwork APIs.
     */
    private String sourceZipUrl;

    private Boolean hasSourceCode;

    private Integer isDeconstructed;

    private String deviceFrame;

    private Date createTime;
    private Date updateTime;

    private static final long serialVersionUID = 1L;
}

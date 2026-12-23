package com.yupi.springbootinit.model.dto.artwork;

import java.io.Serializable;
import java.util.List;
import lombok.Data;

/**
 * Request payload to merge 1-4 visual references into a single unified DESIGN.md Style Board pack.
 */
@Data
public class StyleBoardExportRequest implements Serializable {

    private List<Long> artworkIds;

    private String locale;

    private String projectGoal;

    private static final long serialVersionUID = 1L;
}

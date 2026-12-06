package com.yupi.springbootinit.config;

import com.yupi.springbootinit.seo.ArtworkEnglishSeoHelper;
import jakarta.annotation.Resource;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Incremental schema extension and idempotent backfill for artwork English SEO fields
 * ({@code titleEn}, {@code summaryEn}). Strictly preserves {@code artwork.updateTime}
 * so chronological ordering is unaffected.
 */
@Component
@Slf4j
public class ArtworkEnglishSeoMigrationRunner implements ApplicationRunner {

    @Resource
    private JdbcTemplate jdbcTemplate;

    @Override
    public void run(ApplicationArguments args) {
        try {
            ensureColumnExists("titleEn", "VARCHAR(255) NULL AFTER title");
            ensureColumnExists("summaryEn", "VARCHAR(512) NULL AFTER summary");

            String querySql = "SELECT a.id, a.title, a.titleEn, a.summaryEn, a.memberOnly, "
                    + "a.sourceZipUrl, a.isDeconstructed, c.name AS categoryName, "
                    + "(SELECT t.name FROM artwork_tag at2 JOIN tag t ON t.id = at2.tagId "
                    + " WHERE at2.artworkId = a.id ORDER BY at2.id ASC LIMIT 1) AS tagName "
                    + "FROM artwork a "
                    + "LEFT JOIN category c ON c.id = a.categoryId "
                    + "WHERE a.isDelete = 0 "
                    + "AND (a.titleEn IS NULL OR TRIM(a.titleEn) = '' "
                    + "OR a.summaryEn IS NULL OR TRIM(a.summaryEn) = '')";

            List<Object[]> updates = new ArrayList<>();
            jdbcTemplate.query(querySql, rs -> {
                RowSnapshot row = mapRow(rs);
                String nextTitleEn = StringUtils.isNotBlank(row.titleEn)
                        ? row.titleEn.trim()
                        : ArtworkEnglishSeoHelper.resolveTitleEn(row.id, row.title, row.categoryName, row.tagName);
                String nextSummaryEn = StringUtils.isNotBlank(row.summaryEn)
                        ? row.summaryEn.trim()
                        : ArtworkEnglishSeoHelper.resolveSummaryEn(
                                row.id,
                                nextTitleEn,
                                row.categoryName,
                                row.tagName,
                                row.hasSourceCode,
                                row.isDeconstructed,
                                row.free);
                updates.add(new Object[]{nextTitleEn, nextSummaryEn, row.id});
            });

            if (!updates.isEmpty()) {
                jdbcTemplate.batchUpdate(
                        "UPDATE artwork SET titleEn = ?, summaryEn = ?, updateTime = updateTime WHERE id = ?",
                        updates);
                log.info("Backfilled bilingual English SEO metadata for {} artwork rows (updateTime preserved)",
                        updates.size());
            }
        } catch (Exception e) {
            log.warn("Skipped artwork English SEO startup migration: {}", e.getMessage());
        }
    }

    private void ensureColumnExists(String columnName, String ddlDefinition) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS "
                        + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'artwork' AND COLUMN_NAME = ?",
                Integer.class,
                columnName);
        if (count == null || count == 0) {
            jdbcTemplate.execute("ALTER TABLE artwork ADD COLUMN " + columnName + " " + ddlDefinition);
            log.info("Added incremental column artwork.{}", columnName);
        }
    }

    private static RowSnapshot mapRow(ResultSet rs) throws SQLException {
        RowSnapshot row = new RowSnapshot();
        row.id = rs.getLong("id");
        row.title = rs.getString("title");
        row.titleEn = rs.getString("titleEn");
        row.summaryEn = rs.getString("summaryEn");
        row.categoryName = rs.getString("categoryName");
        row.tagName = rs.getString("tagName");
        row.hasSourceCode = StringUtils.isNotBlank(rs.getString("sourceZipUrl"));
        row.isDeconstructed = rs.getInt("isDeconstructed") == 1;
        row.free = rs.getInt("memberOnly") == 0;
        return row;
    }

    private static final class RowSnapshot {
        private Long id;
        private String title;
        private String titleEn;
        private String summaryEn;
        private String categoryName;
        private String tagName;
        private boolean hasSourceCode;
        private boolean isDeconstructed;
        private boolean free;
    }
}

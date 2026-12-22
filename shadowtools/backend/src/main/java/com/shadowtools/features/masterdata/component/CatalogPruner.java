package com.shadowtools.features.masterdata.component;

import com.shadowtools.features.masterdata.models.ToolCategory;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Removes records outside the curated registry in the catalog sync transaction. */
@Component
@RequiredArgsConstructor
public class CatalogPruner {

    private final JdbcTemplate jdbc;

    /** Hard-deletes any tools outside the curated catalog along with their child metadata rows. */
    public void pruneRemovedTools(Set<String> keepSlugs) {
        if (keepSlugs.isEmpty()) return;
        String marks = String.join(", ", Collections.nCopies(keepSlugs.size(), "?"));
        Object[] slugs = keepSlugs.toArray();
        String sub = "SELECT id FROM tool_definitions WHERE slug NOT IN (" + marks + ")";
        jdbc.update(
                "UPDATE tool_definitions SET merged_into_id = NULL WHERE merged_into_id IN ("
                        + sub
                        + ")",
                slugs);
        jdbc.update(
                "UPDATE tool_definitions SET preset_of_id = NULL WHERE preset_of_id IN ("
                        + sub
                        + ")",
                slugs);
        for (String tbl :
                List.of(
                        "favorite_tools",
                        "tool_content_sections",
                        "tool_faqs",
                        "tool_formats",
                        "tool_limitations",
                        "tool_options",
                        "tool_processing_config",
                        "tool_stats_daily",
                        "tool_steps",
                        "tool_translations",
                        "tool_upload_config")) {
            jdbc.update("DELETE FROM " + tbl + " WHERE tool_id IN (" + sub + ")", slugs);
        }
        Object[] twice = new Object[slugs.length * 2];
        System.arraycopy(slugs, 0, twice, 0, slugs.length);
        System.arraycopy(slugs, 0, twice, slugs.length, slugs.length);
        jdbc.update(
                "DELETE FROM tool_related WHERE tool_id IN ("
                        + sub
                        + ") OR related_tool_id IN ("
                        + sub
                        + ")",
                twice);
        jdbc.update("DELETE FROM tool_definitions WHERE slug NOT IN (" + marks + ")", slugs);
    }

    /**
     * Keeps every seeded category (cats) and removes any other category; tools of a removed
     * category are already pruned.
     */
    public void removeLegacyCategories(ToolCategory pdfCat, Collection<ToolCategory> seeded) {
        if (pdfCat == null) return;
        LinkedHashSet<UUID> keep = new LinkedHashSet<>();
        keep.add(pdfCat.getId());
        for (ToolCategory c : seeded) if (c != null) keep.add(c.getId());
        String marks = String.join(", ", Collections.nCopies(keep.size(), "?"));
        Object[] ids = keep.toArray();
        Object[] withFallback = new Object[ids.length + 1];
        withFallback[0] = pdfCat.getId();
        System.arraycopy(ids, 0, withFallback, 1, ids.length);
        jdbc.update(
                "UPDATE tool_definitions SET category_id = ? WHERE category_id NOT IN ("
                        + marks
                        + ")",
                withFallback);
        jdbc.update(
                "DELETE FROM category_translations WHERE category_id NOT IN (" + marks + ")", ids);
        jdbc.update("DELETE FROM tool_categories WHERE id NOT IN (" + marks + ")", ids);
    }
}

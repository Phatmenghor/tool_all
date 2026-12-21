package com.shadowtools.features.catalog.mapper;

import com.shadowtools.features.catalog.dto.CatalogDtos.CategorySummary;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.service.ToolUsability;
import org.mapstruct.Mapper;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Map;
import java.util.UUID;

/**
 * Tool and category list items. They mix entity fields with live context (worker availability,
 * translations, admin-only audit fields), so the mapping is written out here once and shared by
 * every catalog service.
 */
@Mapper(componentModel = "spring")
public abstract class CatalogMapper {

    @Autowired protected ToolUsability toolUsability;

    /**
     * @param avail live worker availability; @param tr / ctr locale texts (null = base language);
     *     audit fields only for admins
     */
    public ToolSummary toSummary(
            ToolDefinition t,
            Map<String, Boolean> avail,
            boolean admin,
            ToolTranslation tr,
            CategoryTranslation ctr) {
        return new ToolSummary(
                t.getId(),
                t.getCode(),
                nonBlank(tr != null ? tr.getName() : null, t.getName()),
                t.getSlug(),
                t.getCategory().getSlug(),
                nonBlank(ctr != null ? ctr.getName() : null, t.getCategory().getName()),
                t.getCategory().getIcon(),
                nonBlank(tr != null ? tr.getShortDescription() : null, t.getShortDescription()),
                toolUsability.effectiveStrategy(t),
                toolUsability.effectiveEngineCode(t),
                t.getStatus(),
                toolUsability.isPubliclyVisibleAndUsable(t, avail),
                admin ? t.getCreatedAt() : null,
                admin ? t.getUpdatedAt() : null,
                admin ? t.getCreatedBy() : null,
                admin ? t.getUpdatedBy() : null);
    }

    /**
     * @param counts per category: {planned, implemented} tool counts
     */
    public CategorySummary toSummary(
            ToolCategory c, Map<UUID, int[]> counts, boolean admin, CategoryTranslation tr) {
        int[] k = counts.getOrDefault(c.getId(), new int[] {0, 0});
        return new CategorySummary(
                c.getId(),
                c.getCode(),
                nonBlank(tr != null ? tr.getName() : null, c.getName()),
                c.getSlug(),
                c.getIcon(),
                nonBlank(tr != null ? tr.getDescription() : null, c.getDescription()),
                c.getStatus(),
                Math.max(c.getPlannedTools(), k[0]),
                k[1],
                nonBlank(tr != null ? tr.getSeoTitle() : null, c.getSeoTitle()),
                nonBlank(tr != null ? tr.getSeoDescription() : null, c.getSeoDescription()),
                nonBlank(tr != null ? tr.getIntroContent() : null, c.getIntroContent()),
                admin ? c.getCreatedAt() : null,
                admin ? c.getUpdatedAt() : null,
                admin ? c.getCreatedBy() : null,
                admin ? c.getUpdatedBy() : null);
    }

    protected static String nonBlank(String preferred, String fallback) {
        return preferred != null && !preferred.isBlank() ? preferred : fallback;
    }
}

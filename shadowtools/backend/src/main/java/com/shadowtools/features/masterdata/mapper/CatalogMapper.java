package com.shadowtools.features.masterdata.mapper;

import static com.shadowtools.shared.utils.OptionalText.nonBlank;

import com.shadowtools.features.masterdata.dto.response.CatalogSummary;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.models.CatalogTranslation;
import com.shadowtools.features.masterdata.models.ToolCatalog;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.component.ToolUsability;
import com.shadowtools.features.masterdata.dto.request.CatalogCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CatalogUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Map;
import java.util.UUID;

/**
 * Tool and catalog list items. They mix entity fields with live context (worker availability,
 * translations, admin-only audit fields), so the mapping is written out here once and shared by
 * every catalog service.
 */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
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
            CatalogTranslation ctr) {
        return new ToolSummary(
                t.getId(),
                t.getCode(),
                nonBlank(tr != null ? tr.getName() : null, t.getName()),
                t.getSlug(),
                t.getCatalog().getSlug(),
                nonBlank(ctr != null ? ctr.getName() : null, t.getCatalog().getName()),
                t.getCatalog().getIcon(),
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
     * @param counts per catalog: {planned, implemented} tool counts
     */
    public CatalogSummary toSummary(
            ToolCatalog c, Map<UUID, int[]> counts, boolean admin, CatalogTranslation tr) {
        int[] k = counts.getOrDefault(c.getId(), new int[] {0, 0});
        return new CatalogSummary(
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

    /** New catalog from the request; code, sort order and parent are set by the editor. */
    @Mapping(target = "status", defaultValue = "PLANNED")
    public abstract ToolCatalog toEntity(CatalogCreateRequest request);

    /** Applies only the supplied fields (blank text arrives as null thanks to global trimming). */
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    public abstract void updateEntity(
            CatalogUpdateRequest request, @MappingTarget ToolCatalog catalog);

    /** New tool from the request; catalog, code, strategy and status are set by the editor. */
    @Mapping(target = "catalog", ignore = true)
    public abstract ToolDefinition toEntity(ToolCreateRequest request);

    /** Name and description only; catalog, slug and status need checks and stay in the editor. */
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(target = "catalog", ignore = true)
    @Mapping(target = "slug", ignore = true)
    @Mapping(target = "status", ignore = true)
    public abstract void updateEntity(ToolUpdateRequest request, @MappingTarget ToolDefinition tool);

    /** Replaces every translated text, so a missing value clears it. */
    public abstract void updateEntity(
            ToolTranslationDto dto, @MappingTarget ToolTranslation translation);

}

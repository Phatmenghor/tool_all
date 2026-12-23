package com.shadowtools.features.masterdata.mapper;

import static com.shadowtools.shared.utils.OptionalText.nonBlank;

import com.shadowtools.features.masterdata.component.CategoryTree;
import com.shadowtools.features.masterdata.component.ToolUsability;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.models.CategoryTranslation;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import java.util.Map;
import java.util.UUID;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Tool and category list items. They mix entity fields with live context (translations, counts,
 * admin-only audit fields), so the mapping is written out here once and shared by every category
 * service.
 */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public abstract class CategoryMapper {

    @Autowired protected ToolUsability toolUsability;

    /**
     * @param tr tool text for the locale (null = base language)
     * @param ct category texts by node id for the locale (null or empty = base language)
     */
    public ToolSummary toSummary(
            ToolDefinition t, boolean admin, ToolTranslation tr, Map<UUID, CategoryTranslation> ct) {
        return toSummary(t, admin, tr, ct, null);
    }

    public ToolSummary toSummary(
            ToolDefinition t,
            boolean admin,
            ToolTranslation tr,
            Map<UUID, CategoryTranslation> ct,
            Boolean linked) {
        ToolCategory cat = t.getCategory();
        ToolCategory sub = t.getSubcategory();
        ToolCategory grp = t.getGroup();
        String path = cat.getSlug() + "/" + sub.getSlug() + (grp != null ? "/" + grp.getSlug() : "");
        return ToolSummary.builder()
                .id(t.getId())
                .code(t.getCode())
                .name(nonBlank(tr != null ? tr.getName() : null, t.getName()))
                .slug(t.getSlug())
                .categorySlug(cat.getSlug())
                .categoryName(localName(cat, ct))
                .categoryIcon(cat.getIcon())
                .subcategorySlug(sub.getSlug())
                .subcategoryName(localName(sub, ct))
                .groupSlug(grp != null ? grp.getSlug() : null)
                .groupName(grp != null ? localName(grp, ct) : null)
                .path(path)
                .shortDescription(
                        nonBlank(tr != null ? tr.getShortDescription() : null, t.getShortDescription()))
                .strategy(toolUsability.effectiveStrategy(t))
                .engineCode(toolUsability.effectiveEngineCode(t))
                .status(t.getStatus())
                .usable(toolUsability.isPubliclyVisibleAndUsable(t))
                .featured(Boolean.TRUE.equals(t.getFeatured()))
                .popular(Boolean.TRUE.equals(t.getPopularFlag()))
                .newFlag(Boolean.TRUE.equals(t.getNewFlag()))
                .sortOrder(t.getSortOrder() == null ? 0 : t.getSortOrder())
                .linked(linked)
                .createdAt(admin ? t.getCreatedAt() : null)
                .updatedAt(admin ? t.getUpdatedAt() : null)
                .createdBy(admin ? t.getCreatedBy() : null)
                .updatedBy(admin ? t.getUpdatedBy() : null)
                .build();
    }

    /** Localized name of a node, falling back to the base (English) name. */
    public static String localName(ToolCategory c, Map<UUID, CategoryTranslation> ct) {
        CategoryTranslation tr = ct == null ? null : ct.get(c.getId());
        return nonBlank(tr != null ? tr.getName() : null, c.getName());
    }

    /**
     * One node with counts and path from the snapshot; {@code ct} holds localized texts (empty for
     * the base language).
     */
    public CategorySummary toSummary(
            ToolCategory c, CategoryTree.Snapshot snap, boolean admin, Map<UUID, CategoryTranslation> ct) {
        CategoryTranslation tr = ct == null ? null : ct.get(c.getId());
        int[] k = snap.counts(c.getId());
        ToolCategory parent = snap.parentOf(c);
        return CategorySummary.builder()
                .id(c.getId())
                .code(c.getCode())
                .name(nonBlank(tr != null ? tr.getName() : null, c.getName()))
                .slug(c.getSlug())
                .path(snap.path(c))
                .icon(c.getIcon())
                .description(nonBlank(tr != null ? tr.getDescription() : null, c.getDescription()))
                .level(c.getLevel() == null ? 0 : c.getLevel())
                .parentId(parent != null ? parent.getId() : null)
                .parentSlug(parent != null ? parent.getSlug() : null)
                .status(c.getStatus())
                .featured(Boolean.TRUE.equals(c.getFeatured()))
                .sortOrder(c.getSortOrder() == null ? 0 : c.getSortOrder())
                .childCount(snap.children(c.getId()).size())
                .toolCount(k[2])
                .plannedTools(k[0])
                .implementedTools(k[1])
                .seoTitle(nonBlank(tr != null ? tr.getSeoTitle() : null, c.getSeoTitle()))
                .seoDescription(
                        nonBlank(tr != null ? tr.getSeoDescription() : null, c.getSeoDescription()))
                .introContent(nonBlank(tr != null ? tr.getIntroContent() : null, c.getIntroContent()))
                .createdAt(admin ? c.getCreatedAt() : null)
                .updatedAt(admin ? c.getUpdatedAt() : null)
                .createdBy(admin ? c.getCreatedBy() : null)
                .updatedBy(admin ? c.getUpdatedBy() : null)
                .build();
    }

    /** New node from the request; code, sort order, parent and level are set by the editor. */
    @Mapping(target = "status", defaultValue = "PLANNED")
    public abstract ToolCategory toEntity(CategoryCreateRequest request);

    /** Applies only the supplied fields (blank text arrives as null thanks to global trimming). */
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    public abstract void updateEntity(CategoryUpdateRequest request, @MappingTarget ToolCategory category);

    /** New tool from the request; placement, code, strategy and status are set by the editor. */
    @Mapping(target = "category", ignore = true)
    @Mapping(target = "subcategory", ignore = true)
    @Mapping(target = "group", ignore = true)
    public abstract ToolDefinition toEntity(ToolCreateRequest request);

    /** Name and description only; placement, slug and status need checks and stay in the editor. */
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(target = "category", ignore = true)
    @Mapping(target = "subcategory", ignore = true)
    @Mapping(target = "group", ignore = true)
    @Mapping(target = "slug", ignore = true)
    @Mapping(target = "status", ignore = true)
    @Mapping(target = "popularFlag", source = "popular")
    public abstract void updateEntity(ToolUpdateRequest request, @MappingTarget ToolDefinition tool);

    /** Replaces every translated text, so a missing value clears it. */
    public abstract void updateEntity(
            ToolTranslationDto dto, @MappingTarget ToolTranslation translation);
}

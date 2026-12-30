package com.shadowtools.features.masterdata.component;

import static com.shadowtools.shared.constants.CategoryConstants.LOCALE_EN;
import static com.shadowtools.shared.constants.CategoryConstants.LOCALE_KH;
import static com.shadowtools.shared.utils.OptionalText.nonBlank;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolLinkRequest;
import com.shadowtools.features.masterdata.dto.request.ToolMoveRequest;
import com.shadowtools.features.masterdata.dto.response.CategoryTranslationDto;
import com.shadowtools.features.masterdata.models.CategoryTranslation;
import com.shadowtools.features.masterdata.models.ToolCategoryLink;
import com.shadowtools.features.masterdata.repository.CategoryTranslationRepository;
import com.shadowtools.features.masterdata.repository.ToolCategoryLinkRepository;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.mapper.CategoryMapper;
import com.shadowtools.features.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.repository.ToolTranslationRepository;
import com.shadowtools.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Applies administrative category edits within the caller's transaction. */
@Component
@RequiredArgsConstructor
public class CategoryEditor {

    private static final String SLUG_TAKEN = "SLUG_TAKEN";
    private static final String CODE_TAKEN = "CODE_TAKEN";
    private static final String DELETED_CODE_PREFIX = "del_";
    private static final String DELETED_SLUG_PREFIX = "del-";
    private static final int DELETED_CODE_TOKEN_LENGTH = 30;
    private static final int DELETED_SLUG_TOKEN_LENGTH = 20;

    private final ToolCategoryRepository categoryRepository;
    private final CategoryLookup categoryLookup;
    private final ToolDefinitionRepository toolRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final ToolUsability toolUsability;
    private final SecurityUtils securityUtils;
    private final CategoryMapper categoryMapper;
    private final ToolContentMapper toolContentMapper;
    private final CategoryTree categoryTree;
    private final ToolCategoryLinkRepository linkRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;

    /** Applies staff edits and keeps existing English text synchronized. */
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        ToolDefinition t = categoryLookup.requireTool(id);
        if (u.getSubcategoryId() != null || u.getGroupId() != null) {
            UUID subId =
                    u.getSubcategoryId() != null
                            ? u.getSubcategoryId()
                            : t.getSubcategory().getId();
            UUID groupId =
                    u.getGroupId() != null
                            ? u.getGroupId()
                            : (u.getSubcategoryId() != null
                                            && !u.getSubcategoryId().equals(t.getSubcategory().getId())
                                    ? null
                                    : (t.getGroup() == null ? null : t.getGroup().getId()));
            place(t, subId, groupId);
        }
        if (u.getSlug() != null && !u.getSlug().equals(t.getSlug())) {
            if (!toolRepository.findBySlug(u.getSlug()).isEmpty()) {
                throw BusinessException.conflict(
                        "A tool with this slug already exists", SLUG_TAKEN);
            }
            t.setSlug(u.getSlug());
        }
        if (u.getStatus() != null) {
            if ((u.getStatus() == ToolStatus.READY
                            || u.getStatus() == ToolStatus.TESTED
                            || u.getStatus() == ToolStatus.IMPLEMENTED)
                    && !toolUsability.isEngineAvailable(t)) {
                throw BusinessException.unprocessable(
                        "This tool has no processing implementation, so it cannot be marked "
                                + u.getStatus());
            }
            t.setStatus(u.getStatus());
        }
        categoryMapper.updateEntity(u, t);
        toolRepository.save(t);
        toolTranslationRepository
                .findByToolIdAndLocale(id, LOCALE_EN)
                .ifPresent(
                        en -> {
                            if (u.getName() != null) en.setName(t.getName());
                            if (u.getShortDescription() != null)
                                en.setShortDescription(t.getShortDescription());
                            toolTranslationRepository.save(en);
                        });
        return categoryMapper.toSummary(t, true, null, null);
    }

    // ───────────── nodes ─────────────

    /** Creates a category (no parent), subcategory or group with a derived code. */
    public CategorySummary createCategory(CategoryCreateRequest r) {
        if (categoryRepository.findBySlugAndIsDeletedFalse(r.getSlug()).isPresent())
            throw BusinessException.conflict(
                    "A category with this slug already exists", SLUG_TAKEN);
        String code = codeForSlug("cat_", r.getSlug());
        if (categoryRepository.findByCode(code).isPresent())
            throw BusinessException.conflict("A category with this code already exists", CODE_TAKEN);
        ToolCategory parent = r.getParentId() == null ? null : requireCategory(r.getParentId());
        if (parent != null && parent.getLevel() >= CategoryTree.MAX_LEVEL)
            throw BusinessException.unprocessable("A group cannot have children");
        ToolCategory c = categoryMapper.toEntity(r);
        c.setCode(code);
        c.setParent(parent);
        c.setLevel(parent == null ? 0 : parent.getLevel() + 1);
        c.setSortOrder(nextSortOrder(parent == null ? null : parent.getId()));
        c = categoryRepository.save(c);
        applyTranslations(c, r.getTranslations());
        return summary(c);
    }

    /** Applies node edits after checking slug uniqueness. */
    public CategorySummary updateCategory(CategoryUpdateRequest u) {
        ToolCategory c = requireCategory(u.getId());
        if (u.getSlug() != null && !u.getSlug().equals(c.getSlug())) {
            if (categoryRepository.findBySlugAndIsDeletedFalse(u.getSlug()).isPresent()) {
                throw BusinessException.conflict(
                        "A category with this slug already exists", SLUG_TAKEN);
            }
            c.setSlug(u.getSlug());
        }
        categoryMapper.updateEntity(u, c);
        categoryRepository.save(c);
        applyTranslations(c, u.getTranslations());
        return summary(c);
    }

    /** Soft-deletes an empty node and releases its unique identifiers. */
    public void deleteCategory(UUID id) {
        ToolCategory c = requireCategory(id);
        boolean hasChildren =
                !categoryRepository.findByParentIdAndIsDeletedFalseOrderBySortOrderAsc(id).isEmpty();
        if (hasChildren
                || toolRepository.countByCategoryIdAndIsDeletedFalse(id) > 0
                || toolRepository.countBySubcategoryIdAndIsDeletedFalse(id) > 0
                || toolRepository.countByGroupIdAndIsDeletedFalse(id) > 0
                || linkRepository.countByCategoryIdAndIsDeletedFalse(id) > 0) {
            throw BusinessException.conflict(
                    "This category still has subcategories or tools. Move or delete them first.",
                    "CATEGORY_NOT_EMPTY");
        }
        c.softDelete(securityUtils.currentEmail());
        c.setCode(deletedKey(id, DELETED_CODE_PREFIX, DELETED_CODE_TOKEN_LENGTH));
        c.setSlug(deletedKey(id, DELETED_SLUG_PREFIX, DELETED_SLUG_TOKEN_LENGTH));
        categoryRepository.save(c);
    }

    private List<ToolCategory> siblingsOf(UUID parentId) {
        List<ToolCategory> all =
                parentId == null
                        ? categoryRepository.findTopLevelForAdmin()
                        : categoryRepository.findByParentIdAndIsDeletedFalseOrderBySortOrderAsc(parentId);
        return new ArrayList<>(all);
    }

    private int nextSortOrder(UUID parentId) {
        return siblingsOf(parentId).stream().mapToInt(ToolCategory::getSortOrder).max().orElse(0) + 1;
    }

    // ───────────── tool placement ─────────────

    /** Sets the primary subcategory and group of a tool. */
    public ToolSummary moveTool(ToolMoveRequest r) {
        ToolDefinition t = categoryLookup.requireTool(r.getToolId());
        place(t, r.getSubcategoryId(), r.getGroupId());
        toolRepository.save(t);
        return categoryMapper.toSummary(t, true, null, null);
    }

    private void place(ToolDefinition t, UUID subcategoryId, UUID groupId) {
        ToolCategory sub = requireCategory(subcategoryId);
        if (sub.getLevel() != 1)
            throw BusinessException.unprocessable("A tool must be placed in a subcategory");
        ToolCategory grp = null;
        if (groupId != null) {
            grp = requireCategory(groupId);
            if (grp.getLevel() != 2 || grp.getParent() == null || !grp.getParent().getId().equals(sub.getId()))
                throw BusinessException.unprocessable("The group does not belong to this subcategory");
        }
        t.setCategory(sub.getParent());
        t.setSubcategory(sub);
        t.setGroup(grp);
        // a link into a node the tool now sits in is redundant
        for (ToolCategoryLink l : linkRepository.findByToolIdAndIsDeletedFalse(t.getId())) {
            UUID n = l.getCategory().getId();
            if (n.equals(sub.getId()) || n.equals(sub.getParent().getId()) || (grp != null && n.equals(grp.getId()))) {
                l.softDelete(securityUtils.currentEmail());
                linkRepository.save(l);
            }
        }
    }

    /** Links a tool into one more node. */
    public List<CategorySummary> link(ToolLinkRequest r) {
        ToolDefinition t = categoryLookup.requireTool(r.getToolId());
        ToolCategory node = requireCategory(r.getNodeId());
        UUID n = node.getId();
        if (n.equals(t.getCategory().getId())
                || n.equals(t.getSubcategory().getId())
                || (t.getGroup() != null && n.equals(t.getGroup().getId())))
            throw BusinessException.conflict(
                    "The tool already belongs to this node", "ALREADY_PLACED");
        ToolCategoryLink l = linkRepository.findByToolIdAndCategoryId(t.getId(), n)
                .map(existing -> {
                    if (!Boolean.TRUE.equals(existing.getIsDeleted()))
                        throw BusinessException.conflict("The tool is already linked here", "ALREADY_LINKED");
                    existing.restore();
                    return existing;
                })
                .orElseGet(ToolCategoryLink::new);
        l.setTool(t);
        l.setCategory(node);
        linkRepository.save(l);
        return linksOf(t.getId());
    }

    /** Removes a link. */
    public List<CategorySummary> unlink(ToolLinkRequest r) {
        ToolCategoryLink l =
                linkRepository
                        .findByToolIdAndCategoryIdAndIsDeletedFalse(r.getToolId(), r.getNodeId())
                        .orElseThrow(() -> BusinessException.notFound("Link not found"));
        l.softDelete(securityUtils.currentEmail());
        linkRepository.save(l);
        return linksOf(r.getToolId());
    }

    private List<CategorySummary> linksOf(UUID toolId) {
        linkRepository.flush();
        CategoryTree.Snapshot snap = categoryTree.load();
        return linkRepository.findByToolIdAndIsDeletedFalse(toolId).stream()
                .map(l -> categoryMapper.toSummary(l.getCategory(), snap, true, null))
                .toList();
    }

    // ───────────── tools ─────────────

    /** Soft-deletes a tool and releases its unique category identifiers. */
    public void deleteTool(UUID id) {
        ToolDefinition t = categoryLookup.requireTool(id);
        t.softDelete(securityUtils.currentEmail());
        t.setCode(deletedKey(id, DELETED_CODE_PREFIX, DELETED_CODE_TOKEN_LENGTH));
        t.setSlug(deletedKey(id, DELETED_SLUG_PREFIX, DELETED_SLUG_TOKEN_LENGTH));
        toolRepository.save(t);
    }

    /** Returns both editable locales, falling back to base metadata for English. */
    public Map<String, ToolTranslationDto> getToolTranslations(UUID toolId) {
        ToolDefinition t = categoryLookup.requireTool(toolId);
        ToolTranslationDto fallback =
                new ToolTranslationDto(
                        t.getName(),
                        t.getShortDescription(),
                        t.getSeoTitle(),
                        t.getSeoDescription());
        Map<String, ToolTranslationDto> out = new LinkedHashMap<>();
        out.put(
                LOCALE_EN,
                toolTranslationRepository
                        .findByToolIdAndLocale(toolId, LOCALE_EN)
                        .map(
                                tr ->
                                        new ToolTranslationDto(
                                                nonBlank(tr.getName(), t.getName()),
                                                nonBlank(
                                                        tr.getShortDescription(),
                                                        t.getShortDescription()),
                                                nonBlank(tr.getSeoTitle(), t.getSeoTitle()),
                                                nonBlank(
                                                        tr.getSeoDescription(),
                                                        t.getSeoDescription())))
                        .orElse(fallback));
        out.put(
                LOCALE_KH,
                toolTranslationRepository
                        .findByToolIdAndLocale(toolId, LOCALE_KH)
                        .map(toolContentMapper::toDto)
                        .orElse(new ToolTranslationDto(null, null, null, null)));
        return out;
    }

    /** Saves supplied locales and mirrors English fields onto the tool. */
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        ToolDefinition t = categoryLookup.requireTool(toolId);
        if (u.getEn() != null) {
            applyTranslation(t, LOCALE_EN, u.getEn());
            if (u.getEn().getName() != null
                    && u.getEn().getName().length() >= 2)
                t.setName(u.getEn().getName());
            if (u.getEn().getShortDescription() != null)
                t.setShortDescription(u.getEn().getShortDescription());
            t.setSeoTitle(u.getEn().getSeoTitle());
            t.setSeoDescription(u.getEn().getSeoDescription());
            toolRepository.save(t);
        }
        if (u.getKh() != null) applyTranslation(t, LOCALE_KH, u.getKh());
    }

    private void applyTranslation(ToolDefinition t, String locale, ToolTranslationDto d) {
        ToolTranslation tr =
                toolTranslationRepository
                        .findByToolIdAndLocale(t.getId(), locale)
                        .orElseGet(
                                () -> {
                                    ToolTranslation n = new ToolTranslation();
                                    n.setTool(t);
                                    n.setLocale(locale);
                                    return n;
                                });
        categoryMapper.updateEntity(d, tr);
        tr.setNeedsReview(false);
        toolTranslationRepository.save(tr);
    }

    private CategorySummary summary(ToolCategory c) {
        categoryRepository.flush();
        return categoryMapper.toSummary(c, categoryTree.load(), true, null);
    }

    /** Saves supplied locales ("en", "kh"); other keys are rejected. */
    private void applyTranslations(
            ToolCategory c, Map<String, CategoryTranslationDto> translations) {
        if (translations == null) return;
        for (Map.Entry<String, CategoryTranslationDto> e : translations.entrySet()) {
            String locale = e.getKey() == null ? "" : e.getKey().toLowerCase(java.util.Locale.ROOT);
            if (!LOCALE_EN.equals(locale) && !LOCALE_KH.equals(locale))
                throw BusinessException.badRequest("Unknown locale: " + e.getKey());
            CategoryTranslationDto d = e.getValue();
            if (d == null) continue;
            CategoryTranslation tr =
                    categoryTranslationRepository
                            .findByCategoryIdAndLocale(c.getId(), locale)
                            .orElseGet(
                                    () -> {
                                        CategoryTranslation n = new CategoryTranslation();
                                        n.setCategory(c);
                                        n.setLocale(locale);
                                        return n;
                                    });
            tr.setName(d.getName());
            tr.setDescription(d.getDescription());
            tr.setSeoTitle(d.getSeoTitle());
            tr.setSeoDescription(d.getSeoDescription());
            tr.setIntroContent(d.getIntroContent());
            tr.setNeedsReview(false);
            categoryTranslationRepository.save(tr);
            if (LOCALE_EN.equals(locale)) {
                if (d.getName() != null && d.getName().length() >= 2) c.setName(d.getName());
                if (d.getDescription() != null) c.setDescription(d.getDescription());
                categoryRepository.save(c);
            }
        }
    }

    private ToolCategory requireCategory(UUID id) {
        return categoryRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Category not found"));
    }

    private static String codeForSlug(String prefix, String slug) {
        String code = prefix + slug.replace('-', '_');
        return code.substring(0, Math.min(code.length(), 40));
    }

    private static String deletedKey(UUID id, String prefix, int tokenLength) {
        return prefix + id.toString().replace("-", "").substring(0, tokenLength);
    }
}

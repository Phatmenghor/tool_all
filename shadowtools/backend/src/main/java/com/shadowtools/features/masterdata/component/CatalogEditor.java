package com.shadowtools.features.masterdata.component;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.mapper.CatalogMapper;
import com.shadowtools.features.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.repository.ToolTranslationRepository;
import com.shadowtools.features.middleware.worker.component.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Applies administrative catalog edits within the caller's transaction. */
@Component
@RequiredArgsConstructor
public class CatalogEditor {

    private static final int MIN_TRANSLATED_NAME_LENGTH = 2;

    private static final String ENGLISH = "en";
    private static final String KHMER = "kh";
    private static final String CUSTOM_STRATEGY = "CUSTOM";
    private static final String SLUG_TAKEN = "SLUG_TAKEN";
    private static final String CODE_TAKEN = "CODE_TAKEN";
    private static final String CATEGORY_CODE_PREFIX = "cat_";
    private static final String CUSTOM_TOOL_CODE_PREFIX = "custom_";
    private static final String DELETED_CODE_PREFIX = "del_";
    private static final String DELETED_SLUG_PREFIX = "del-";
    private static final int MAX_CODE_LENGTH = 40;
    private static final int DELETED_CODE_TOKEN_LENGTH = 30;
    private static final int DELETED_SLUG_TOKEN_LENGTH = 20;

    private final ToolCategoryRepository categoryRepository;
    private final CatalogLookup catalogLookup;
    private final ToolDefinitionRepository toolRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final ToolUsability toolUsability;
    private final WorkerClient workerClient;
    private final SecurityUtils securityUtils;
    private final CatalogMapper catalogMapper;
    private final ToolContentMapper toolContentMapper;
    private final ToolContentSeeder toolContentSeeder;
    private final CatalogCategoryCounts categoryCounts;

    /** Applies staff edits and keeps existing English text synchronized. */
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        ToolDefinition t = catalogLookup.requireTool(id);
        if (u.getCategoryId() != null && !u.getCategoryId().equals(t.getCategory().getId())) {
            ToolCategory cat = requireCategory(u.getCategoryId());
            t.setCategory(cat);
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
        catalogMapper.updateEntity(u, t);
        toolRepository.save(t);
        toolTranslationRepository
                .findByToolIdAndLocale(id, ENGLISH)
                .ifPresent(
                        en -> {
                            if (u.getName() != null) en.setName(t.getName());
                            if (u.getShortDescription() != null)
                                en.setShortDescription(t.getShortDescription());
                            toolTranslationRepository.save(en);
                        });
        return catalogMapper.toSummary(t, workerClient.availableTools(), true, null, null);
    }

    /** Applies category edits after checking slug uniqueness. */
    public CategorySummary updateCategory(UUID id, CategoryUpdateRequest u) {
        ToolCategory c = requireCategory(id);
        if (u.getSlug() != null && !u.getSlug().equals(c.getSlug())) {
            if (categoryRepository.findBySlugAndIsDeletedFalse(u.getSlug()).isPresent()) {
                throw BusinessException.conflict(
                        "A category with this slug already exists", SLUG_TAKEN);
            }
            c.setSlug(u.getSlug());
        }
        catalogMapper.updateEntity(u, c);
        categoryRepository.save(c);
        return catalogMapper.toSummary(c, categoryCounts.load(), true, null);
    }

    /** Creates a category with a derived code and the next display position. */
    public CategorySummary createCategory(CategoryCreateRequest r) {
        if (categoryRepository.findBySlugAndIsDeletedFalse(r.getSlug()).isPresent())
            throw BusinessException.conflict(
                    "A category with this slug already exists", SLUG_TAKEN);
        String code = codeForSlug(CATEGORY_CODE_PREFIX, r.getSlug());
        if (categoryRepository.findByCode(code).isPresent())
            throw BusinessException.conflict(
                    "A category with this code already exists", CODE_TAKEN);
        ToolCategory c = catalogMapper.toEntity(r);
        c.setCode(code);
        c.setSortOrder(
                categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                                .mapToInt(ToolCategory::getSortOrder)
                                .max()
                                .orElse(0)
                        + 1);
        c =
                categoryRepository.save(
                        c); // save() may return a merged copy (entities carry a @Version), so keep
        // its result
        return catalogMapper.toSummary(c, categoryCounts.load(), true, null);
    }

    /** Soft-deletes an empty category and releases its unique catalog identifiers. */
    public void deleteCategory(UUID id) {
        ToolCategory c = requireCategory(id);
        if (toolRepository.countByCategoryIdAndIsDeletedFalse(id) > 0) {
            throw BusinessException.conflict(
                    "This category still has tools. Delete its tools first.", "CATEGORY_NOT_EMPTY");
        }
        c.softDelete(securityUtils.currentEmail());
        c.setCode(
                deletedKey(
                        id,
                        DELETED_CODE_PREFIX,
                        DELETED_CODE_TOKEN_LENGTH)); // frees the unique code / slug for reuse
        c.setSlug(deletedKey(id, DELETED_SLUG_PREFIX, DELETED_SLUG_TOKEN_LENGTH));
        categoryRepository.save(c);
    }

    /** Creates a planned tool with starter content for staff to edit. */
    public ToolSummary createTool(ToolCreateRequest r) {
        ToolCategory cat = requireCategory(r.getCategoryId());
        if (!toolRepository.findBySlug(r.getSlug()).isEmpty())
            throw BusinessException.conflict("A tool with this slug already exists", SLUG_TAKEN);
        String code = codeForSlug(CUSTOM_TOOL_CODE_PREFIX, r.getSlug());
        if (toolRepository.findByCode(code).isPresent())
            throw BusinessException.conflict("A tool with this code already exists", CODE_TAKEN);
        ToolDefinition t = catalogMapper.toEntity(r);
        t.setCode(code);
        t.setCategory(cat);
        t.setStrategy(CUSTOM_STRATEGY);
        t.setStatus(
                ToolStatus.PLANNED); // a new tool is always "planned": only the processing service
        // can make it usable
        t = toolRepository.saveAndFlush(t);
        toolContentSeeder.seedStarter(t); // editable starter guide (EN + KH) from the first minute
        return catalogMapper.toSummary(t, workerClient.availableTools(), true, null, null);
    }

    /** Soft-deletes a tool and releases its unique catalog identifiers. */
    public void deleteTool(UUID id) {
        ToolDefinition t = catalogLookup.requireTool(id);
        t.softDelete(securityUtils.currentEmail());
        t.setCode(deletedKey(id, DELETED_CODE_PREFIX, DELETED_CODE_TOKEN_LENGTH));
        t.setSlug(deletedKey(id, DELETED_SLUG_PREFIX, DELETED_SLUG_TOKEN_LENGTH));
        toolRepository.save(t);
    }

    /** Returns both editable locales, falling back to base metadata for English. */
    public Map<String, ToolTranslationDto> getToolTranslations(UUID toolId) {
        ToolDefinition t = catalogLookup.requireTool(toolId);
        ToolTranslationDto fallback =
                new ToolTranslationDto(
                        t.getName(),
                        t.getShortDescription(),
                        t.getSeoTitle(),
                        t.getSeoDescription());
        Map<String, ToolTranslationDto> out = new LinkedHashMap<>();
        out.put(
                ENGLISH,
                toolTranslationRepository
                        .findByToolIdAndLocale(toolId, ENGLISH)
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
                KHMER,
                toolTranslationRepository
                        .findByToolIdAndLocale(toolId, KHMER)
                        .map(toolContentMapper::toDto)
                        .orElse(new ToolTranslationDto(null, null, null, null)));
        return out;
    }

    /** Saves supplied locales and mirrors English fields onto the tool. */
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        ToolDefinition t = catalogLookup.requireTool(toolId);
        if (u.getEn() != null) {
            applyTranslation(t, ENGLISH, u.getEn());
            if (u.getEn().getName() != null
                    && u.getEn().getName().length() >= MIN_TRANSLATED_NAME_LENGTH)
                t.setName(u.getEn().getName());
            if (u.getEn().getShortDescription() != null)
                t.setShortDescription(u.getEn().getShortDescription());
            t.setSeoTitle(u.getEn().getSeoTitle());
            t.setSeoDescription(u.getEn().getSeoDescription());
            toolRepository.save(t);
        }
        if (u.getKh() != null) applyTranslation(t, KHMER, u.getKh());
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
        catalogMapper.updateEntity(d, tr);
        tr.setNeedsReview(false);
        toolTranslationRepository.save(tr);
    }

    private ToolCategory requireCategory(UUID id) {
        return categoryRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Category not found"));
    }

    private static String nonBlank(String preferred, String fallback) {
        return preferred != null && !preferred.isBlank() ? preferred : fallback;
    }

    private static String codeForSlug(String prefix, String slug) {
        String code = prefix + slug.replace('-', '_');
        return code.substring(0, Math.min(code.length(), MAX_CODE_LENGTH));
    }

    private static String deletedKey(UUID id, String prefix, int tokenLength) {
        return prefix + id.toString().replace("-", "").substring(0, tokenLength);
    }
}

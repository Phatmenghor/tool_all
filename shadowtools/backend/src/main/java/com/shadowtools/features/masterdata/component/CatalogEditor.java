package com.shadowtools.features.masterdata.component;

import static com.shadowtools.shared.constants.CatalogConstants.LOCALE_EN;
import static com.shadowtools.shared.constants.CatalogConstants.LOCALE_KH;
import static com.shadowtools.shared.utils.OptionalText.nonBlank;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.dto.request.CatalogCreateRequest;
import com.shadowtools.features.masterdata.dto.response.CatalogSummary;
import com.shadowtools.features.masterdata.dto.request.CatalogUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.mapper.CatalogMapper;
import com.shadowtools.features.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.masterdata.models.ToolCatalog;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.repository.ToolCatalogRepository;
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

    private static final String SLUG_TAKEN = "SLUG_TAKEN";
    private static final String CODE_TAKEN = "CODE_TAKEN";
    private static final String DELETED_CODE_PREFIX = "del_";
    private static final String DELETED_SLUG_PREFIX = "del-";
    private static final int DELETED_CODE_TOKEN_LENGTH = 30;
    private static final int DELETED_SLUG_TOKEN_LENGTH = 20;

    private final ToolCatalogRepository catalogRepository;
    private final CatalogLookup catalogLookup;
    private final ToolDefinitionRepository toolRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final ToolUsability toolUsability;
    private final WorkerClient workerClient;
    private final SecurityUtils securityUtils;
    private final CatalogMapper catalogMapper;
    private final ToolContentMapper toolContentMapper;
    private final ToolStarterContent starterContent;
    private final ToolCatalogCounts catalogCounts;

    /** Applies staff edits and keeps existing English text synchronized. */
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        ToolDefinition t = catalogLookup.requireTool(id);
        if (u.getCatalogId() != null && !u.getCatalogId().equals(t.getCatalog().getId())) {
            ToolCatalog cat = requireCatalog(u.getCatalogId());
            t.setCatalog(cat);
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
                .findByToolIdAndLocale(id, LOCALE_EN)
                .ifPresent(
                        en -> {
                            if (u.getName() != null) en.setName(t.getName());
                            if (u.getShortDescription() != null)
                                en.setShortDescription(t.getShortDescription());
                            toolTranslationRepository.save(en);
                        });
        return catalogMapper.toSummary(t, workerClient.availableTools(), true, null, null);
    }

    /** Applies catalog edits after checking slug uniqueness. */
    public CatalogSummary updateCatalog(UUID id, CatalogUpdateRequest u) {
        ToolCatalog c = requireCatalog(id);
        if (u.getSlug() != null && !u.getSlug().equals(c.getSlug())) {
            if (catalogRepository.findBySlugAndIsDeletedFalse(u.getSlug()).isPresent()) {
                throw BusinessException.conflict(
                        "A catalog with this slug already exists", SLUG_TAKEN);
            }
            c.setSlug(u.getSlug());
        }
        catalogMapper.updateEntity(u, c);
        catalogRepository.save(c);
        return catalogMapper.toSummary(c, catalogCounts.load(), true, null);
    }

    /** Creates a catalog with a derived code and the next display position. */
    public CatalogSummary createCatalog(CatalogCreateRequest r) {
        if (catalogRepository.findBySlugAndIsDeletedFalse(r.getSlug()).isPresent())
            throw BusinessException.conflict(
                    "A catalog with this slug already exists", SLUG_TAKEN);
        String code = codeForSlug("cat_", r.getSlug());
        if (catalogRepository.findByCode(code).isPresent())
            throw BusinessException.conflict(
                    "A catalog with this code already exists", CODE_TAKEN);
        ToolCatalog c = catalogMapper.toEntity(r);
        c.setCode(code);
        c.setSortOrder(
                catalogRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                                .mapToInt(ToolCatalog::getSortOrder)
                                .max()
                                .orElse(0)
                        + 1);
        c =
                catalogRepository.save(
                        c); // save() may return a merged copy (entities carry a @Version), so keep
        // its result
        return catalogMapper.toSummary(c, catalogCounts.load(), true, null);
    }

    /** Soft-deletes an empty catalog and releases its unique catalog identifiers. */
    public void deleteCatalog(UUID id) {
        ToolCatalog c = requireCatalog(id);
        if (toolRepository.countByCatalogIdAndIsDeletedFalse(id) > 0) {
            throw BusinessException.conflict(
                    "This catalog still has tools. Delete its tools first.", "CATALOG_NOT_EMPTY");
        }
        c.softDelete(securityUtils.currentEmail());
        c.setCode(
                deletedKey(
                        id,
                        DELETED_CODE_PREFIX,
                        DELETED_CODE_TOKEN_LENGTH)); // frees the unique code / slug for reuse
        c.setSlug(deletedKey(id, DELETED_SLUG_PREFIX, DELETED_SLUG_TOKEN_LENGTH));
        catalogRepository.save(c);
    }

    /** Creates a planned tool with starter content for staff to edit. */
    public ToolSummary createTool(ToolCreateRequest r) {
        ToolCatalog cat = requireCatalog(r.getCatalogId());
        if (!toolRepository.findBySlug(r.getSlug()).isEmpty())
            throw BusinessException.conflict("A tool with this slug already exists", SLUG_TAKEN);
        String code = codeForSlug("custom_", r.getSlug());
        if (toolRepository.findByCode(code).isPresent())
            throw BusinessException.conflict("A tool with this code already exists", CODE_TAKEN);
        ToolDefinition t = catalogMapper.toEntity(r);
        t.setCode(code);
        t.setCatalog(cat);
        t.setStrategy("CUSTOM");
        t.setStatus(
                ToolStatus.PLANNED); // a new tool is always "planned": only the processing service
        // can make it usable
        t = toolRepository.saveAndFlush(t);
        starterContent.seed(t); // editable starter guide (EN + KH) from the first minute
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
        ToolDefinition t = catalogLookup.requireTool(toolId);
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
        catalogMapper.updateEntity(d, tr);
        tr.setNeedsReview(false);
        toolTranslationRepository.save(tr);
    }

    private ToolCatalog requireCatalog(UUID id) {
        return catalogRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("Catalog not found"));
    }

    private static String codeForSlug(String prefix, String slug) {
        String code = prefix + slug.replace('-', '_');
        return code.substring(0, Math.min(code.length(), 40));
    }

    private static String deletedKey(UUID id, String prefix, int tokenLength) {
        return prefix + id.toString().replace("-", "").substring(0, tokenLength);
    }
}

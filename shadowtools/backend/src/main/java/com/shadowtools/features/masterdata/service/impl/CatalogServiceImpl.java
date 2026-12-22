package com.shadowtools.features.masterdata.service.impl;

import static com.shadowtools.shared.constants.CatalogConstants.LOCALE_EN;
import static com.shadowtools.shared.utils.OptionalText.nonBlank;
import static com.shadowtools.shared.constants.CatalogConstants.LOCALE_KH;
import static com.shadowtools.shared.constants.CatalogConstants.MAX_HIGHLIGHTED_TOOLS;
import static com.shadowtools.shared.constants.CatalogConstants.MIN_HIGHLIGHTED_TOOLS;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.component.ToolCatalogCounts;
import com.shadowtools.features.masterdata.component.CatalogEditor;
import com.shadowtools.features.masterdata.component.CatalogLookup;
import com.shadowtools.features.masterdata.dto.request.CatalogCreateRequest;
import com.shadowtools.features.masterdata.dto.filter.CatalogFilterRequest;
import com.shadowtools.features.masterdata.dto.response.CatalogSummary;
import com.shadowtools.features.masterdata.dto.request.CatalogUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.mapper.CatalogMapper;
import com.shadowtools.features.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.masterdata.models.CatalogTranslation;
import com.shadowtools.features.masterdata.models.ToolCatalog;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolTranslation;
import com.shadowtools.features.masterdata.repository.CatalogTranslationRepository;
import com.shadowtools.features.masterdata.repository.ToolCatalogRepository;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.masterdata.repository.ToolTranslationRepository;
import com.shadowtools.features.masterdata.service.CatalogService;
import com.shadowtools.features.masterdata.service.ToolContentService;
import com.shadowtools.features.masterdata.component.ToolUsability;
import com.shadowtools.features.masterdata.specification.CatalogSpecification;
import com.shadowtools.features.masterdata.specification.ToolSpecification;
import com.shadowtools.features.middleware.worker.component.WorkerClient;
import com.shadowtools.shared.constants.CacheNames;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/** Serves catalog reads and owns transaction and cache boundaries for catalog edits. */
@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogServiceImpl implements CatalogService {

    /** This bean's proxy, for calls that must go through @Cacheable. */
    @Autowired
    @Lazy
    private CatalogService self;

    private final CatalogEditor editor;
    private final ToolCatalogCounts catalogCounts;
    private final ToolCatalogRepository catalogRepository;
    private final CatalogLookup catalogLookup;
    private final ToolDefinitionRepository toolRepository;
    private final CatalogTranslationRepository catalogTranslationRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final PaginationMapper paginationMapper;
    private final WorkerClient workerClient;
    private final ToolUsability toolUsability;
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final ToolContentService toolContentService;
    private final ToolContentMapper toolContentMapper;
    private final CatalogMapper catalogMapper;

    // ───────────── public ─────────────

    /**
     * Public catalogs, optionally narrowed by name or slug. Goes through {@code self} so the
     * per-locale cache applies.
     */
    @Override
    public List<CatalogSummary> getCatalogs(String locale, String search) {
        List<CatalogSummary> all = self.getCatalogs(locale);
        if (search == null || search.isBlank()) return all;
        String q = search.trim().toLowerCase(Locale.ROOT);
        return all.stream()
                .filter(
                        c ->
                                c.getName().toLowerCase(Locale.ROOT).contains(q)
                                        || c.getSlug().contains(q))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.CATALOGS, key = "'en'", sync = true)
    public List<CatalogSummary> getCatalogs() {
        return getCatalogs(LOCALE_EN);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.CATALOGS, key = "#locale", sync = true)
    public List<CatalogSummary> getCatalogs(String locale) {
        Map<UUID, int[]> counts = catalogCounts.load();
        Map<UUID, CatalogTranslation> catTrans = catTranslations(locale);
        // the public site only shows top-level catalogs that have at least one tool people can
        // use
        return catalogRepository.findTopLevelPublic().stream()
                .filter(c -> counts.getOrDefault(c.getId(), new int[] {0, 0})[1] > 0)
                .map(c -> summary(c, counts, false, catTrans.get(c.getId())))
                .toList();
    }

    @Override
    public List<CatalogSummary> getAllCatalogsForAdmin() {
        Map<UUID, int[]> counts = catalogCounts.load();
        return catalogRepository.findTopLevelForAdmin().stream()
                .map(c -> summary(c, counts, true, null))
                .toList();
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin) {
        return searchTools(f, admin, LOCALE_EN);
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(
            ToolFilterRequest f, boolean admin, String locale) {
        Pageable base = PaginationUtils.createPageable(f);
        Pageable pageable =
                PageRequest.of(
                        base.getPageNumber(),
                        base.getPageSize(),
                        base.getSort().and(Sort.by(Sort.Direction.ASC, "id")));
        Page<ToolDefinition> page =
                toolRepository.findAll(ToolSpecification.filter(f, admin), pageable);
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = admin ? Map.of() : toolTranslations(locale);
        Map<UUID, CatalogTranslation> ct = admin ? Map.of() : catTranslations(locale);
        return paginationMapper.toPaginationResponse(
                page,
                list ->
                        list.stream()
                                .map(
                                        t ->
                                                tool(
                                                        t,
                                                        avail,
                                                        admin,
                                                        tt.get(t.getId()),
                                                        ct.get(t.getCatalog().getId())))
                                .toList());
    }

    @Override
    @Cacheable(cacheNames = CacheNames.TOOL_DETAIL, key = "#slug + ':en'", sync = true)
    public ToolDetail getTool(String slug) {
        return getTool(slug, LOCALE_EN);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.TOOL_DETAIL, key = "#slug + ':' + #locale", sync = true)
    public ToolDetail getTool(String slug, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        ToolDefinition t =
                catalogLookup
                        .firstBySlug(slug)
                        .filter(x -> toolUsability.isPubliclyConfigured(x))
                        .orElseThrow(CatalogLookup::toolNotFound);
        return buildToolDetail(t, slug, locale, avail);
    }

    @Override
    public ToolDetail getToolForAdmin(String slug, String locale) {
        // deliberately NO active / enabled / published / archived / catalog / status filter: staff
        // may preview anything that is not deleted
        ToolDefinition t = catalogLookup.requirePreviewTool(slug);
        return buildToolDetail(t, slug, locale, workerClient.availableTools());
    }

    private ToolDetail buildToolDetail(
            ToolDefinition t, String slug, String locale, Map<String, Boolean> avail) {
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CatalogTranslation> ct = catTranslations(locale);
        JsonNode def = readDefinition(t);
        JsonNode presetOptions = readPresetOptions(t);
        String presetOfSlug = t.getPresetOf() != null ? t.getPresetOf().getSlug() : null;
        List<ToolSummary> related = relatedTools(t, avail, tt, ct);
        String canonical = props.getSite().getPublicUrl() + "/" + slug;
        ToolTranslation tr = tt.get(t.getId());
        String seoTitle = nonBlank(tr != null ? tr.getSeoTitle() : null, t.getSeoTitle());
        String seoDesc =
                nonBlank(tr != null ? tr.getSeoDescription() : null, t.getSeoDescription());
        String kw = nonBlank(tr != null ? tr.getKeywords() : null, t.getKeywords());
        String limitations = nonBlank(tr != null ? tr.getLimitations() : null, t.getLimitations());
        return new ToolDetail(
                tool(t, avail, false, tr, ct.get(t.getCatalog().getId())),
                def,
                limitations,
                seoTitle,
                seoDesc,
                kw,
                canonical,
                t.getVersionLabel(),
                presetOfSlug,
                presetOptions,
                related);
    }

    private JsonNode readDefinition(ToolDefinition t) {
        try {
            return mapper.readTree(t.getDefinitionJson() == null ? "{}" : t.getDefinitionJson());
        } catch (JsonProcessingException e) {
            log.warn("Invalid definition JSON on tool {}", t.getSlug());
            return mapper.createObjectNode();
        }
    }

    private JsonNode readPresetOptions(ToolDefinition t) {
        JsonNode presetOptions = null;
        if (t.getPresetOptionsJson() != null && !t.getPresetOptionsJson().isBlank()) {
            try {
                presetOptions = mapper.readTree(t.getPresetOptionsJson());
            } catch (JsonProcessingException e) {
                log.warn("Invalid preset JSON on tool {}", t.getSlug());
            }
        }
        return presetOptions;
    }

    private List<ToolSummary> relatedTools(
            ToolDefinition t,
            Map<String, Boolean> avail,
            Map<UUID, ToolTranslation> tt,
            Map<UUID, CatalogTranslation> ct) {
        List<String> slugs =
                Arrays.stream(Optional.ofNullable(t.getRelatedSlugs()).orElse("").split(","))
                        .map(String::trim)
                        .filter(s -> !s.isBlank())
                        .toList();
        if (slugs.isEmpty()) return List.of();
        Map<String, ToolDefinition> bySlug =
                toolRepository
                        .findByCatalogIdAndSlugInAndIsDeletedFalseAndActiveTrue(
                                t.getCatalog().getId(), slugs)
                        .stream()
                        .filter(x -> toolUsability.isPubliclyVisibleAndUsable(x, avail))
                        .collect(Collectors.toMap(ToolDefinition::getSlug, x -> x, (a, b) -> a));
        return slugs.stream()
                .map(bySlug::get)
                .filter(Objects::nonNull)
                .map(x -> tool(x, avail, false, tt.get(x.getId()), ct.get(x.getCatalog().getId())))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.POPULAR_TOOLS, key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getPopular(int limit) {
        return getPopular(limit, LOCALE_EN);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.POPULAR_TOOLS, key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getPopular(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CatalogTranslation> ct = catTranslations(locale);
        return toolRepository.findPopular(ToolSpecification.USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCatalog().getId())))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.RECENT_TOOLS, key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getRecent(int limit) {
        return getRecent(limit, LOCALE_EN);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.RECENT_TOOLS, key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getRecent(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CatalogTranslation> ct = catTranslations(locale);
        return toolRepository.findRecent(ToolSpecification.USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCatalog().getId())))
                .toList();
    }

    @Override
    public List<SitemapEntryResponse> getSitemapEntries() {
        List<SitemapEntryResponse> out = new ArrayList<>();
        for (ToolDefinition t : toolRepository.findAllActive()) {
            // PLANNED / disabled / unpublished / archived / unimplemented-client tools must not be
            // indexed
            if (!toolUsability.isPubliclyConfigured(t)) {
                continue;
            }
            out.add(
                    new SitemapEntryResponse(
                            "/" + t.getSlug(),
                            iso(t.getUpdatedAt() != null ? t.getUpdatedAt() : t.getCreatedAt())));
        }
        return out;
    }

    // ───────────── admin ─────────────

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.RECENT_TOOLS, allEntries = true)
            })
    @Override
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        return editor.updateTool(id, u);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public CatalogSummary updateCatalog(UUID id, CatalogUpdateRequest u) {
        return editor.updateCatalog(id, u);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<CatalogSummary> searchCatalogs(CatalogFilterRequest f) {
        Specification<ToolCatalog> s = CatalogSpecification.filter(f);
        Page<ToolCatalog> page = catalogRepository.findAll(s, PaginationUtils.createPageable(f));
        Map<UUID, int[]> counts = catalogCounts.load();
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(c -> summary(c, counts, true, null)).toList());
    }

    @Override
    @Transactional(readOnly = true)
    public ToolSummary getToolById(UUID id) {
        ToolDefinition t = catalogLookup.requireTool(id);
        return tool(t, workerClient.availableTools(), true);
    }

    @Override
    @Transactional(readOnly = true)
    public CatalogSummary getCatalogById(UUID id) {
        ToolCatalog c =
                catalogRepository
                        .findByIdAndIsDeletedFalse(id)
                        .orElseThrow(() -> BusinessException.notFound("Catalog not found"));
        return summary(c, catalogCounts.load(), true, null);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public CatalogSummary createCatalog(CatalogCreateRequest r) {
        return editor.createCatalog(r);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public void deleteCatalog(UUID id) {
        editor.deleteCatalog(id);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.RECENT_TOOLS, allEntries = true)
            })
    @Override
    public ToolSummary createTool(ToolCreateRequest r) {
        return editor.createTool(r);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.RECENT_TOOLS, allEntries = true)
            })
    @Override
    public void deleteTool(UUID id) {
        editor.deleteTool(id);
    }

    @Override
    public Map<String, ToolTranslationDto> getToolTranslations(UUID toolId) {
        return editor.getToolTranslations(toolId);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATALOGS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.RECENT_TOOLS, allEntries = true)
            })
    @Override
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        editor.updateToolTranslations(toolId, u);
    }

    // ───────────── mapping ─────────────

    private Map<UUID, CatalogTranslation> catTranslations(String locale) {
        if (!LOCALE_KH.equals(locale)) return Map.of();
        return catalogTranslationRepository.findByLocale(LOCALE_KH).stream()
                .collect(Collectors.toMap(ct -> ct.getCatalog().getId(), ct -> ct, (a, b) -> a));
    }

    private Map<UUID, ToolTranslation> toolTranslations(String locale) {
        if (!LOCALE_KH.equals(locale)) return Map.of();
        return toolTranslationRepository.findByLocale(LOCALE_KH).stream()
                .collect(Collectors.toMap(tt -> tt.getTool().getId(), tt -> tt, (a, b) -> a));
    }


    private CatalogSummary summary(
            ToolCatalog c, Map<UUID, int[]> counts, boolean admin, CatalogTranslation tr) {
        return catalogMapper.toSummary(c, counts, admin, tr);
    }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin) {
        return tool(t, avail, admin, null, null);
    }

    private ToolSummary tool(
            ToolDefinition t,
            Map<String, Boolean> avail,
            boolean admin,
            ToolTranslation tr,
            CatalogTranslation ctr) {
        return catalogMapper.toSummary(t, avail, admin, tr, ctr);
    }

    private static String iso(LocalDateTime t) {
        return t == null ? null : t.toLocalDate().toString();
    }

    private static int clamp(int n) {
        return Math.min(Math.max(n, MIN_HIGHLIGHTED_TOOLS), MAX_HIGHLIGHTED_TOOLS);
    }
}

package com.shadowtools.features.catalog.service.impl;

import static com.shadowtools.features.catalog.dto.CatalogDtos.MAX_HIGHLIGHTED_TOOLS;
import static com.shadowtools.features.catalog.dto.CatalogDtos.MIN_HIGHLIGHTED_TOOLS;

import com.shadowtools.shared.constants.CacheNames;
import com.shadowtools.features.catalog.component.CatalogLookup;
import com.shadowtools.features.catalog.mapper.CatalogMapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.features.catalog.component.CatalogEditor;
import com.shadowtools.features.catalog.component.CatalogCategoryCounts;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.mapper.ToolContentMapper;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolTranslationRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.catalog.specification.CategorySpecification;
import com.shadowtools.features.catalog.specification.ToolSpecification;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.*;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Serves catalog reads and owns transaction and cache boundaries for catalog edits. */
@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogServiceImpl implements CatalogService {

    private static final int TOP_LEVEL = 0;
    private static final String DEFAULT_SORT = "sortOrder";
    private static final String CREATED_AT_SORT = "createdAt";
    private static final String ENGLISH = "en";
    private static final String KHMER = "kh";

    /** This bean's proxy, for calls that must go through @Cacheable. */
    @org.springframework.beans.factory.annotation.Autowired
    @org.springframework.context.annotation.Lazy
    private CatalogService self;

    private static final List<ToolStatus> USABLE = ToolSpecification.USABLE;
    private static final Set<String> SORTABLE =
            Set.of(DEFAULT_SORT, "name", "useCount", CREATED_AT_SORT);

    private final CatalogEditor editor;
    private final CatalogCategoryCounts categoryCounts;
    private final ToolCategoryRepository categoryRepository;
    private final CatalogLookup catalogLookup;
    private final ToolDefinitionRepository toolRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;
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
     * Public categories, optionally narrowed by name or slug. Goes through {@code self} so the
     * per-locale cache applies.
     */
    @Override
    public List<CategorySummary> getCategories(String locale, String search) {
        List<CategorySummary> all = self.getCategories(locale);
        if (search == null || search.isBlank()) return all;
        String q = search.trim().toLowerCase(java.util.Locale.ROOT);
        return all.stream()
                .filter(
                        c ->
                                c.getName().toLowerCase(java.util.Locale.ROOT).contains(q)
                                        || c.getSlug().contains(q))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.CATEGORIES, key = "'en'", sync = true)
    public List<CategorySummary> getCategories() {
        return getCategories(ENGLISH);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.CATEGORIES, key = "#locale", sync = true)
    public List<CategorySummary> getCategories(String locale) {
        Map<UUID, int[]> counts = categoryCounts.load();
        Map<UUID, CategoryTranslation> catTrans = catTranslations(locale);
        // the public site only shows top-level categories that have at least one tool people can
        // use
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(
                        c ->
                                (c.getLevel() == null || c.getLevel() == TOP_LEVEL)
                                        && c.getStatus() != CategoryStatus.DISABLED
                                        && counts.getOrDefault(c.getId(), new int[] {0, 0})[1] > 0)
                .map(c -> summary(c, counts, false, catTrans.get(c.getId())))
                .toList();
    }

    @Override
    public List<CategorySummary> getAllCategoriesForAdmin() {
        Map<UUID, int[]> counts = categoryCounts.load();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getLevel() == null || c.getLevel() == TOP_LEVEL)
                .map(c -> summary(c, counts, true, null))
                .toList();
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin) {
        return searchTools(f, admin, ENGLISH);
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(
            ToolFilterRequest f, boolean admin, String locale) {
        String sort = SORTABLE.contains(f.getSortBy()) ? f.getSortBy() : DEFAULT_SORT;
        String dir = CREATED_AT_SORT.equals(f.getSortBy()) ? f.getSortDirection() : ("ASC");
        Pageable base = PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), sort, dir);
        Pageable pageable =
                PageRequest.of(
                        base.getPageNumber(),
                        base.getPageSize(),
                        base.getSort().and(Sort.by(Sort.Direction.ASC, "id")));
        Page<ToolDefinition> page =
                toolRepository.findAll(ToolSpecification.filter(f, admin), pageable);
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = admin ? Map.of() : toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = admin ? Map.of() : catTranslations(locale);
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
                                                        ct.get(t.getCategory().getId())))
                                .toList());
    }

    @Override
    @Cacheable(cacheNames = CacheNames.TOOL_DETAIL, key = "#slug + ':en'", sync = true)
    public ToolDetail getTool(String slug) {
        return getTool(slug, ENGLISH);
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
        // deliberately NO active / enabled / published / archived / category / status filter: staff
        // may preview anything that is not deleted
        ToolDefinition t = catalogLookup.requirePreviewTool(slug);
        return buildToolDetail(t, slug, locale, workerClient.availableTools());
    }

    private ToolDetail buildToolDetail(
            ToolDefinition t, String slug, String locale, Map<String, Boolean> avail) {
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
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
                tool(t, avail, false, tr, ct.get(t.getCategory().getId())),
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
            Map<UUID, CategoryTranslation> ct) {
        Map<String, ToolDefinition> byCatSlug =
                toolRepository.findAllActive().stream()
                        .filter(
                                x ->
                                        toolUsability.isPubliclyVisibleAndUsable(x, avail)
                                                && x.getCategory()
                                                        .getId()
                                                        .equals(t.getCategory().getId()))
                        .collect(Collectors.toMap(ToolDefinition::getSlug, x -> x, (a, b) -> a));
        return Arrays.stream(Optional.ofNullable(t.getRelatedSlugs()).orElse("").split(","))
                .filter(s -> !s.isBlank())
                .map(byCatSlug::get)
                .filter(Objects::nonNull)
                .map(x -> tool(x, avail, false, tt.get(x.getId()), ct.get(x.getCategory().getId())))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.POPULAR_TOOLS, key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getPopular(int limit) {
        return getPopular(limit, ENGLISH);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.POPULAR_TOOLS, key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getPopular(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return toolRepository.findPopular(USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCategory().getId())))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.RECENT_TOOLS, key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getRecent(int limit) {
        return getRecent(limit, ENGLISH);
    }

    @Override
    @Cacheable(cacheNames = CacheNames.RECENT_TOOLS, key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getRecent(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return toolRepository.findRecent(USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCategory().getId())))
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
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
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
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public CategorySummary updateCategory(UUID id, CategoryUpdateRequest u) {
        return editor.updateCategory(id, u);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f) {
        Specification<ToolCategory> s = CategorySpecification.filter(f);
        Page<ToolCategory> page =
                categoryRepository.findAll(
                        s,
                        PaginationUtils.createPageable(
                                f.getPageNo(),
                                f.getPageSize(),
                                f.getSortBy(),
                                f.getSortDirection(),
                                Set.of(CREATED_AT_SORT, "updatedAt"),
                                DEFAULT_SORT,
                                "ASC"));
        Map<UUID, int[]> counts = categoryCounts.load();
        return paginationMapper.toPaginationResponse(
                page, list -> list.stream().map(c -> summary(c, counts, true, null)).toList());
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public CategorySummary createCategory(CategoryCreateRequest r) {
        return editor.createCategory(r);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true)
            })
    @Override
    public void deleteCategory(UUID id) {
        editor.deleteCategory(id);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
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
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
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
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.RECENT_TOOLS, allEntries = true)
            })
    @Override
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        editor.updateToolTranslations(toolId, u);
    }

    // ───────────── mapping ─────────────

    private Map<UUID, CategoryTranslation> catTranslations(String locale) {
        if (!KHMER.equals(locale)) return Map.of();
        return categoryTranslationRepository.findByLocale(KHMER).stream()
                .collect(Collectors.toMap(ct -> ct.getCategory().getId(), ct -> ct, (a, b) -> a));
    }

    private Map<UUID, ToolTranslation> toolTranslations(String locale) {
        if (!KHMER.equals(locale)) return Map.of();
        return toolTranslationRepository.findByLocale(KHMER).stream()
                .collect(Collectors.toMap(tt -> tt.getTool().getId(), tt -> tt, (a, b) -> a));
    }

    private static String nonBlank(String preferred, String fallback) {
        return (preferred != null && !preferred.isBlank()) ? preferred : fallback;
    }

    private CategorySummary summary(
            ToolCategory c, Map<UUID, int[]> counts, boolean admin, CategoryTranslation tr) {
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
            CategoryTranslation ctr) {
        return catalogMapper.toSummary(t, avail, admin, tr, ctr);
    }

    private static String iso(java.time.LocalDateTime t) {
        return t == null ? null : t.toLocalDate().toString();
    }

    private static int clamp(int n) {
        return Math.min(Math.max(n, MIN_HIGHLIGHTED_TOOLS), MAX_HIGHLIGHTED_TOOLS);
    }
}

package com.shadowtools.features.catalog.service.impl;

import com.shadowtools.features.catalog.mapper.CatalogMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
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
import com.shadowtools.features.catalog.service.ToolContentSeeder;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.catalog.specification.CategorySpecification;
import com.shadowtools.features.catalog.specification.ToolSpecification;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.*;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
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

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogServiceImpl implements CatalogService {

    /** This bean's proxy, for calls that must go through @Cacheable. */
    @org.springframework.beans.factory.annotation.Autowired @org.springframework.context.annotation.Lazy
    private CatalogService self;

    private static final List<ToolStatus> USABLE = ToolSpecification.USABLE;
    private static final Set<String> SORTABLE = Set.of("sortOrder", "name", "useCount", "createdAt");

    private final ToolCategoryRepository categoryRepository;
    private final ToolDefinitionRepository toolRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final PaginationMapper paginationMapper;
    private final WorkerClient workerClient;
    private final ToolUsability toolUsability;
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;
    private final ToolContentSeeder toolContentSeeder;
    private final ToolContentService toolContentService;
    private final ToolContentMapper toolContentMapper;
    private final CatalogMapper catalogMapper;

    // ───────────── public ─────────────

    /** Public categories, optionally narrowed by name or slug. Goes through {@code self} so the per-locale cache applies. */
    @Override
    public List<CategorySummary> getCategories(String locale, String search) {
        List<CategorySummary> all = self.getCategories(locale);
        if (search == null || search.isBlank()) return all;
        String q = search.trim().toLowerCase(java.util.Locale.ROOT);
        return all.stream().filter(c -> c.name().toLowerCase(java.util.Locale.ROOT).contains(q) || c.slug().contains(q)).toList();
    }

    @Override
    @Cacheable(cacheNames = "categories", key = "'en'", sync = true)
    public List<CategorySummary> getCategories() { return getCategories("en"); }

    @Override
    @Cacheable(cacheNames = "categories", key = "#locale", sync = true)
    public List<CategorySummary> getCategories(String locale) {
        Map<UUID, int[]> counts = counts();
        Map<UUID, CategoryTranslation> catTrans = catTranslations(locale);
        // the public site only shows top-level categories that have at least one tool people can use
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> (c.getLevel() == null || c.getLevel() == 0)
                        && c.getStatus() != CategoryStatus.DISABLED
                        && counts.getOrDefault(c.getId(), new int[]{0, 0})[1] > 0)
                .map(c -> summary(c, counts, false, catTrans.get(c.getId()))).toList();
    }

    @Override
    public List<CategorySummary> getAllCategoriesForAdmin() {
        Map<UUID, int[]> counts = counts();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getLevel() == null || c.getLevel() == 0)
                .map(c -> summary(c, counts, true, null)).toList();
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin) { return searchTools(f, admin, "en"); }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin, String locale) {
        String sort = SORTABLE.contains(f.getSortBy()) ? f.getSortBy() : "sortOrder";
        String dir = "createdAt".equals(f.getSortBy()) ? f.getSortDirection() : ("ASC");
        Pageable base = PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), sort, dir);
        Pageable pageable = PageRequest.of(base.getPageNumber(), base.getPageSize(), base.getSort().and(Sort.by(Sort.Direction.ASC, "id")));
        Page<ToolDefinition> page = toolRepository.findAll(ToolSpecification.filter(f, admin), pageable);
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = admin ? Map.of() : toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = admin ? Map.of() : catTranslations(locale);
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(t -> tool(t, avail, admin, tt.get(t.getId()), ct.get(t.getCategory().getId()))).toList());
    }

    @Override
    @Cacheable(cacheNames = "toolDetail", key = "#slug + ':en'", sync = true)
    public ToolDetail getTool(String slug) { return getTool(slug, "en"); }

    @Override
    @Cacheable(cacheNames = "toolDetail", key = "#slug + ':' + #locale", sync = true)
    public ToolDetail getTool(String slug, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        ToolDefinition t = toolRepository.findBySlug(slug).stream().findFirst()
                .filter(x -> toolUsability.isPubliclyConfigured(x))
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return buildToolDetail(t, slug, locale, avail);
    }

    @Override
    public ToolDetail getToolForAdmin(String slug, String locale) {
        // deliberately NO active / enabled / published / archived / category / status filter: staff may preview anything that is not deleted
        ToolDefinition t = toolRepository.findBySlug(slug).stream()
                .filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()))
                .findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return buildToolDetail(t, slug, locale, workerClient.availableTools());
    }

    private ToolDetail buildToolDetail(ToolDefinition t, String slug, String locale, Map<String, Boolean> avail) {
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        JsonNode def;
        try {
            def = mapper.readTree(t.getDefinitionJson() == null ? "{}" : t.getDefinitionJson());
        } catch (Exception e) {
            def = mapper.createObjectNode();
        }
        JsonNode presetOptions = null;
        if (t.getPresetOptionsJson() != null && !t.getPresetOptionsJson().isBlank()) {
            try {
                presetOptions = mapper.readTree(t.getPresetOptionsJson());
            } catch (Exception ignored) {}
        }
        String presetOfSlug = t.getPresetOf() != null ? t.getPresetOf().getSlug() : null;
        Map<String, ToolDefinition> byCatSlug = toolRepository.findAllActive().stream()
                .filter(x -> toolUsability.isPubliclyVisibleAndUsable(x, avail)
                        && x.getCategory().getId().equals(t.getCategory().getId()))
                .collect(Collectors.toMap(ToolDefinition::getSlug, x -> x, (a, b) -> a));
        List<ToolSummary> related = Arrays.stream(Optional.ofNullable(t.getRelatedSlugs()).orElse("").split(","))
                .filter(s -> !s.isBlank()).map(byCatSlug::get).filter(Objects::nonNull)
                .map(x -> tool(x, avail, false, tt.get(x.getId()), ct.get(x.getCategory().getId()))).toList();
        String canonical = props.getSite().getPublicUrl() + "/" + slug;
        ToolTranslation tr = tt.get(t.getId());
        String seoTitle = nonBlank(tr != null ? tr.getSeoTitle() : null, t.getSeoTitle());
        String seoDesc = nonBlank(tr != null ? tr.getSeoDescription() : null, t.getSeoDescription());
        String kw = nonBlank(tr != null ? tr.getKeywords() : null, t.getKeywords());
        String limitations = nonBlank(tr != null ? tr.getLimitations() : null, t.getLimitations());
        return new ToolDetail(tool(t, avail, false, tr, ct.get(t.getCategory().getId())), def, limitations, seoTitle, seoDesc, kw, canonical, t.getVersionLabel(), presetOfSlug, presetOptions, related);
    }

    @Override
    @Cacheable(cacheNames = "popularTools", key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getPopular(int limit) { return getPopular(limit, "en"); }

    @Override
    @Cacheable(cacheNames = "popularTools", key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getPopular(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return toolRepository.findPopular(USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCategory().getId()))).toList();
    }

    @Override
    @Cacheable(cacheNames = "recentTools", key = "#limit + ':en'", sync = true)
    public List<ToolSummary> getRecent(int limit) { return getRecent(limit, "en"); }

    @Override
    @Cacheable(cacheNames = "recentTools", key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getRecent(int limit, String locale) {
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return toolRepository.findRecent(USABLE, PageRequest.of(0, clamp(limit))).stream()
                .map(t -> tool(t, avail, false, tt.get(t.getId()), ct.get(t.getCategory().getId()))).toList();
    }

    @Override
    public List<SitemapEntryResponse> getSitemapEntries() {
        List<SitemapEntryResponse> out = new ArrayList<>();
        for (ToolDefinition t : toolRepository.findAllActive()) {
            // PLANNED / disabled / unpublished / archived / unimplemented-client tools must not be indexed
            if (!toolUsability.isPubliclyConfigured(t)) {
                continue;
            }
            out.add(new SitemapEntryResponse("/" + t.getSlug(), iso(t.getUpdatedAt() != null ? t.getUpdatedAt() : t.getCreatedAt())));
        }
        return out;
    }

    // ───────────── admin ─────────────

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    @Override
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (u.getCategoryId() != null && !u.getCategoryId().equals(t.getCategory().getId())) {
            ToolCategory cat = categoryRepository.findByIdAndIsDeletedFalse(u.getCategoryId())
                    .orElseThrow(() -> BusinessException.notFound("Category not found"));
            t.setCategory(cat);
        }
        if (u.getSlug() != null && !u.getSlug().isBlank()) {
            String newSlug = u.getSlug().trim();
            if (!newSlug.equals(t.getSlug())) {
                if (!toolRepository.findBySlug(newSlug).isEmpty()) {
                    throw BusinessException.conflict("A tool with this slug already exists", "SLUG_TAKEN");
                }
                t.setSlug(newSlug);
            }
        }
        if (u.getStatus() != null) {
            if ((u.getStatus() == ToolStatus.READY || u.getStatus() == ToolStatus.TESTED || u.getStatus() == ToolStatus.IMPLEMENTED)
                    && !toolUsability.isEngineAvailable(t)) {
                throw BusinessException.unprocessable("This tool has no processing implementation, so it cannot be marked " + u.getStatus());
            }
            t.setStatus(u.getStatus());
        }
        if (u.getName() != null && !u.getName().isBlank()) t.setName(u.getName().trim());
        if (u.getShortDescription() != null) t.setShortDescription(blankToNull(u.getShortDescription()));
        toolRepository.save(t);
        toolTranslationRepository.findByToolIdAndLocale(id, "en").ifPresent(en -> {
            if (u.getName() != null && !u.getName().isBlank()) en.setName(t.getName());
            if (u.getShortDescription() != null) en.setShortDescription(t.getShortDescription());
            toolTranslationRepository.save(en);
        });
        auditLogService.record(securityUtils.currentEmail(), "UPDATE", "TOOL", t.getId().toString(), t.getCode() + " status=" + t.getStatus());
        return tool(t, workerClient.availableTools(), true);
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    @Override
    public CategorySummary updateCategory(UUID id, CategoryUpdateRequest u) {
        ToolCategory c = categoryRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Category not found"));
        if (u.getSlug() != null && !u.getSlug().isBlank()) {
            String newSlug = u.getSlug().trim();
            if (!newSlug.equals(c.getSlug())) {
                if (categoryRepository.findBySlugAndIsDeletedFalse(newSlug).isPresent()) {
                    throw BusinessException.conflict("A category with this slug already exists", "SLUG_TAKEN");
                }
                c.setSlug(newSlug);
            }
        }
        if (u.getStatus() != null) c.setStatus(u.getStatus());
        if (u.getName() != null && !u.getName().isBlank()) c.setName(u.getName());
        if (u.getIcon() != null && !u.getIcon().isBlank()) c.setIcon(u.getIcon().trim());
        if (u.getDescription() != null) c.setDescription(u.getDescription());
        if (u.getSeoTitle() != null) c.setSeoTitle(u.getSeoTitle());
        if (u.getSeoDescription() != null) c.setSeoDescription(u.getSeoDescription());
        if (u.getIntroContent() != null) c.setIntroContent(u.getIntroContent());
        categoryRepository.save(c);
        auditLogService.record(securityUtils.currentEmail(), "UPDATE", "TOOL_CATEGORY", c.getId().toString(), c.getCode() + " status=" + c.getStatus());
        return summary(c, counts(), true);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f) {
        Specification<ToolCategory> s = CategorySpecification.filter(f);
        Page<ToolCategory> page = categoryRepository.findAll(s, PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), f.getSortBy(), f.getSortDirection(), Set.of("createdAt", "updatedAt"), "sortOrder", "ASC"));
        Map<UUID, int[]> counts = counts();
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(c -> summary(c, counts, true)).toList());
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    @Override
    public CategorySummary createCategory(CategoryCreateRequest r) {
        if (categoryRepository.findBySlugAndIsDeletedFalse(r.getSlug()).isPresent()) throw BusinessException.conflict("A category with this slug already exists", "SLUG_TAKEN");
        String code = "cat_" + r.getSlug().replace("-", "_");
        if (code.length() > 40) code = code.substring(0, 40);
        if (categoryRepository.findByCode(code).isPresent()) throw BusinessException.conflict("A category with this code already exists", "CODE_TAKEN");
        ToolCategory c = new ToolCategory();
        c.setCode(code);
        c.setName(r.getName().trim());
        c.setSlug(r.getSlug());
        c.setIcon(r.getIcon());
        c.setDescription(r.getDescription());
        c.setStatus(r.getStatus() == null ? CategoryStatus.PLANNED : r.getStatus());
        c.setSeoTitle(r.getSeoTitle());
        c.setSeoDescription(r.getSeoDescription());
        c.setIntroContent(r.getIntroContent());
        c.setSortOrder(categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream().mapToInt(ToolCategory::getSortOrder).max().orElse(0) + 1);
        c = categoryRepository.save(c); // save() may return a merged copy (entities carry a @Version), so keep its result
        auditLogService.record(securityUtils.currentEmail(), "CREATE", "TOOL_CATEGORY", c.getId().toString(), c.getCode());
        return summary(c, counts(), true);
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    @Override
    public void deleteCategory(UUID id) {
        ToolCategory c = categoryRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Category not found"));
        if (toolRepository.countByCategoryIdAndIsDeletedFalse(id) > 0) {
            throw BusinessException.conflict("This category still has tools. Delete its tools first.", "CATEGORY_NOT_EMPTY");
        }
        String former = c.getCode();
        String token = id.toString().replace("-", "");
        c.softDelete(securityUtils.currentEmail());
        c.setCode("del_" + token.substring(0, 30)); // frees the unique code / slug for reuse
        c.setSlug("del-" + token.substring(0, 20));
        categoryRepository.save(c);
        auditLogService.record(securityUtils.currentEmail(), "DELETE", "TOOL_CATEGORY", id.toString(), former);
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    @Override
    public ToolSummary createTool(ToolCreateRequest r) {
        ToolCategory cat = categoryRepository.findByIdAndIsDeletedFalse(r.getCategoryId()).orElseThrow(() -> BusinessException.notFound("Category not found"));
        if (!toolRepository.findBySlug(r.getSlug()).isEmpty()) throw BusinessException.conflict("A tool with this slug already exists", "SLUG_TAKEN");
        String code = "custom_" + r.getSlug().replace("-", "_");
        if (code.length() > 40) code = code.substring(0, 40);
        if (toolRepository.findByCode(code).isPresent()) throw BusinessException.conflict("A tool with this code already exists", "CODE_TAKEN");
        ToolDefinition t = new ToolDefinition();
        t.setCode(code);
        t.setCategory(cat);
        t.setName(r.getName().trim());
        t.setSlug(r.getSlug());
        t.setShortDescription(blankToNull(r.getShortDescription()));
        t.setStrategy("CUSTOM");
        t.setStatus(ToolStatus.PLANNED); // a new tool is always "planned": only the processing service can make it usable
        t = toolRepository.saveAndFlush(t);
        toolContentSeeder.seedStarter(t);   // editable starter guide (EN + KH) from the first minute
        auditLogService.record(securityUtils.currentEmail(), "CREATE", "TOOL", t.getId().toString(), t.getCode());
        return tool(t, workerClient.availableTools(), true);
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    @Override
    public void deleteTool(UUID id) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        String former = t.getCode();
        String token = id.toString().replace("-", "");
        t.softDelete(securityUtils.currentEmail());
        t.setCode("del_" + token.substring(0, 30));
        t.setSlug("del-" + token.substring(0, 20));
        toolRepository.save(t);
        auditLogService.record(securityUtils.currentEmail(), "DELETE", "TOOL", id.toString(), former);
    }

    @Override
    public Map<String, ToolTranslationDto> getToolTranslations(UUID toolId) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        ToolTranslationDto fallback = new ToolTranslationDto(t.getName(), t.getShortDescription(), t.getSeoTitle(), t.getSeoDescription());
        Map<String, ToolTranslationDto> out = new LinkedHashMap<>();
        out.put("en", toolTranslationRepository.findByToolIdAndLocale(toolId, "en")
                .map(tr -> new ToolTranslationDto(
                        nonBlank(tr.getName(), t.getName()),
                        nonBlank(tr.getShortDescription(), t.getShortDescription()),
                        nonBlank(tr.getSeoTitle(), t.getSeoTitle()),
                        nonBlank(tr.getSeoDescription(), t.getSeoDescription())))
                .orElse(fallback));
        out.put("kh", toolTranslationRepository.findByToolIdAndLocale(toolId, "kh")
                .map(toolContentMapper::toDto)
                .orElse(new ToolTranslationDto(null, null, null, null)));
        return out;
    }

    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    @Override
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (u.en() != null) {
            applyTranslation(t, "en", u.en());
            if (u.en().name() != null && u.en().name().trim().length() >= 2) t.setName(u.en().name().trim());
            if (u.en().shortDescription() != null) t.setShortDescription(blankToNull(u.en().shortDescription()));
            t.setSeoTitle(blankToNull(u.en().seoTitle()));
            t.setSeoDescription(blankToNull(u.en().seoDescription()));
            toolRepository.save(t);
        }
        if (u.kh() != null) applyTranslation(t, "kh", u.kh());
        auditLogService.record(securityUtils.currentEmail(), "UPDATE", "TOOL_TRANSLATIONS", t.getId().toString(), t.getCode());
    }

    private void applyTranslation(ToolDefinition t, String locale, ToolTranslationDto d) {
        ToolTranslation tr = toolTranslationRepository.findByToolIdAndLocale(t.getId(), locale).orElseGet(() -> {
            ToolTranslation n = new ToolTranslation();
            n.setTool(t);
            n.setLocale(locale);
            return n;
        });
        tr.setName(blankToNull(d.name()));
        tr.setShortDescription(blankToNull(d.shortDescription()));
        tr.setSeoTitle(blankToNull(d.seoTitle()));
        tr.setSeoDescription(blankToNull(d.seoDescription()));
        tr.setNeedsReview(false);
        toolTranslationRepository.save(tr);
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    // ───────────── mapping ─────────────

    private Map<UUID, int[]> counts() {
        Map<UUID, int[]> m = new HashMap<>();
        for (ToolDefinition t : toolRepository.findAllActive()) {
            int[] arr = m.computeIfAbsent(t.getCategory().getId(), k -> new int[]{0, 0});
            arr[0]++;
            if (toolUsability.isPubliclyConfigured(t)) {
                arr[1]++;
            }
        }
        return m;
    }

    private Map<UUID, CategoryTranslation> catTranslations(String locale) {
        if (!"kh".equals(locale)) return Map.of();
        return categoryTranslationRepository.findByLocale("kh").stream()
                .collect(Collectors.toMap(ct -> ct.getCategory().getId(), ct -> ct, (a, b) -> a));
    }

    private Map<UUID, ToolTranslation> toolTranslations(String locale) {
        if (!"kh".equals(locale)) return Map.of();
        return toolTranslationRepository.findByLocale("kh").stream()
                .collect(Collectors.toMap(tt -> tt.getTool().getId(), tt -> tt, (a, b) -> a));
    }

    private static String nonBlank(String preferred, String fallback) {
        return (preferred != null && !preferred.isBlank()) ? preferred : fallback;
    }

    private CategorySummary summary(ToolCategory c, Map<UUID, int[]> counts, boolean admin) { return summary(c, counts, admin, null); }

    private CategorySummary summary(ToolCategory c, Map<UUID, int[]> counts, boolean admin, CategoryTranslation tr) {
        return catalogMapper.toSummary(c, counts, admin, tr);
    }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin) { return tool(t, avail, admin, null, null); }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin, ToolTranslation tr, CategoryTranslation ctr) {
        return catalogMapper.toSummary(t, avail, admin, tr, ctr);
    }

    private static String iso(java.time.LocalDateTime t) { return t == null ? null : t.toLocalDate().toString(); }
    private static int clamp(int n) { return Math.min(Math.max(n, 1), 50); }

}

package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import com.shadowtools.shared.specification.BaseSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogServiceImpl implements CatalogService {

    private static final List<ToolStatus> USABLE = List.of(ToolStatus.IMPLEMENTED, ToolStatus.TESTED, ToolStatus.READY);
    private static final Set<String> SORTABLE = Set.of("sortOrder", "name", "useCount", "createdAt");

    private final ToolCategoryRepository categoryRepository;
    private final ToolDefinitionRepository toolRepository;
    private final PaginationMapper paginationMapper;
    private final WorkerClient workerClient;
    private final ToolUsability toolUsability;
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;

    // ───────────── public ─────────────

    @Override
    @Cacheable(cacheNames = "categories", sync = true)
    public List<CategorySummary> getCategories() {
        Map<UUID, int[]> counts = counts();
        // the public site only shows top-level categories that have at least one tool people can use
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> (c.getLevel() == null || c.getLevel() == 0)
                        && c.getStatus() != CategoryStatus.DISABLED
                        && counts.getOrDefault(c.getId(), new int[]{0, 0})[1] > 0)
                .map(c -> summary(c, counts)).toList();
    }

    @Override
    public List<CategorySummary> getAllCategoriesForAdmin() {
        Map<UUID, int[]> counts = counts();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getLevel() == null || c.getLevel() == 0)
                .map(c -> summary(c, counts, true)).toList();
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin) {
        String sort = SORTABLE.contains(f.getSortBy()) ? f.getSortBy() : "sortOrder";
        String dir = "createdAt".equals(f.getSortBy()) ? f.getSortDirection() : ("ASC");
        Page<ToolDefinition> page = toolRepository.findAll(spec(f, admin), PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), sort, dir));
        Map<String, Boolean> avail = workerClient.availableTools();
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(t -> tool(t, avail, admin)).toList());
    }

    private Specification<ToolDefinition> spec(ToolFilterRequest f, boolean admin) {
        Specification<ToolDefinition> s = Specification.<ToolDefinition>where(BaseSpecification.active())
                .and((r, q, cb) -> admin ? (f.getActive() == null ? cb.conjunction() : cb.equal(r.get("active"), f.getActive())) : cb.isTrue(r.get("active")));
        if (!admin) {
            s = s.and((r, q, cb) -> cb.isTrue(r.get("enabled")));
            s = s.and((r, q, cb) -> cb.isTrue(r.get("published")));
            s = s.and((r, q, cb) -> cb.isFalse(r.get("archived")));
            s = s.and((r, q, cb) -> cb.notEqual(r.get("category").get("status"), CategoryStatus.DISABLED));
            s = s.and((r, q, cb) -> r.get("status").in(USABLE)); // public: only tools people can actually use
        }
        if (f.getCategorySlug() != null && !f.getCategorySlug().isBlank())
            s = s.and((r, q, cb) -> cb.equal(r.get("category").get("slug"), f.getCategorySlug()));
        if (f.getGroupSlug() != null && !f.getGroupSlug().isBlank())
            s = s.and((r, q, cb) -> cb.equal(r.get("group").get("slug"), f.getGroupSlug()));
        if (f.getStatus() != null) s = s.and((r, q, cb) -> cb.equal(r.get("status"), f.getStatus()));
        if (f.getTier() != null) s = s.and((r, q, cb) -> cb.equal(r.get("tier"), f.getTier()));
        if (Boolean.TRUE.equals(f.getUsableOnly())) s = s.and((r, q, cb) -> r.get("status").in(USABLE));
        if (f.getSearch() != null && !f.getSearch().isBlank()) {
            String p = "%" + f.getSearch().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            s = s.and((r, q, cb) -> cb.or(cb.like(cb.lower(r.get("name")), p), cb.like(cb.lower(r.get("shortDescription")), p),
                    cb.like(cb.lower(r.get("keywords")), p), cb.like(cb.lower(r.get("slug")), p)));
        }
        return s;
    }

    @Override
    @Cacheable(cacheNames = "toolDetail", key = "#slug", sync = true)
    public ToolDetail getTool(String slug) {
        Map<String, Boolean> avail = workerClient.availableTools();
        ToolDefinition t = toolRepository.findBySlug(slug).stream().findFirst()
                .filter(x -> toolUsability.isPubliclyConfigured(x))
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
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
                .filter(s -> !s.isBlank()).map(byCatSlug::get).filter(Objects::nonNull).map(x -> tool(x, avail)).toList();
        String canonical = props.getSite().getPublicUrl() + "/" + slug;
        return new ToolDetail(tool(t, avail), def, t.getLimitations(), t.getSeoTitle(), t.getSeoDescription(), t.getKeywords(), canonical, t.getVersionLabel(), presetOfSlug, presetOptions, related);
    }

    @Override
    @Cacheable(cacheNames = "popularTools", key = "#limit", sync = true)
    public List<ToolSummary> getPopular(int limit) {
        Map<String, Boolean> avail = workerClient.availableTools();
        return toolRepository.findPopular(USABLE, PageRequest.of(0, clamp(limit))).stream().map(t -> tool(t, avail)).toList();
    }

    @Override
    @Cacheable(cacheNames = "recentTools", key = "#limit", sync = true)
    public List<ToolSummary> getRecent(int limit) {
        Map<String, Boolean> avail = workerClient.availableTools();
        return toolRepository.findRecent(USABLE, PageRequest.of(0, clamp(limit))).stream().map(t -> tool(t, avail)).toList();
    }

    @Override
    @Cacheable(cacheNames = "featuredTools", key = "#limit", sync = true)
    public List<ToolSummary> getFeatured(int limit) {
        Map<String, Boolean> avail = workerClient.availableTools();
        return toolRepository.findFeatured(USABLE, PageRequest.of(0, clamp(limit))).stream().map(t -> tool(t, avail)).toList();
    }

    @Override
    public List<SitemapEntry> getSitemapEntries() {
        List<SitemapEntry> out = new ArrayList<>();
        for (ToolDefinition t : toolRepository.findAllActive()) {
            // PLANNED / disabled / unpublished / archived / unimplemented-client tools must not be indexed
            if (!toolUsability.isPubliclyConfigured(t)) {
                continue;
            }
            out.add(new SitemapEntry("/" + t.getSlug(), iso(t.getUpdatedAt() != null ? t.getUpdatedAt() : t.getCreatedAt())));
        }
        return out;
    }

    // ───────────── admin ─────────────

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true),
            @CacheEvict(cacheNames = "featuredTools", allEntries = true)
    })
    public ToolSummary updateTool(UUID id, ToolAdminUpdate u) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (u.getStatus() != null) {
            if ((u.getStatus() == ToolStatus.READY || u.getStatus() == ToolStatus.TESTED || u.getStatus() == ToolStatus.IMPLEMENTED)
                    && !toolUsability.isEngineAvailable(t)) {
                throw BusinessException.unprocessable("This tool has no processing implementation, so it cannot be marked " + u.getStatus());
            }
            t.setStatus(u.getStatus());
        }
        if (u.getFeatured() != null) t.setFeatured(u.getFeatured());
        toolRepository.save(t);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL", t.getId().toString(), t.getCode() + " status=" + t.getStatus() + " featured=" + t.getFeatured());
        return tool(t, workerClient.availableTools(), true);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    public CategorySummary updateCategory(UUID id, CategoryAdminUpdate u) {
        ToolCategory c = categoryRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Category not found"));
        if (u.getStatus() != null) c.setStatus(u.getStatus());
        if (u.getName() != null && !u.getName().isBlank()) c.setName(u.getName());
        if (u.getDescription() != null) c.setDescription(u.getDescription());
        if (u.getSeoTitle() != null) c.setSeoTitle(u.getSeoTitle());
        if (u.getSeoDescription() != null) c.setSeoDescription(u.getSeoDescription());
        if (u.getIntroContent() != null) c.setIntroContent(u.getIntroContent());
        categoryRepository.save(c);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL_CATEGORY", c.getId().toString(), c.getCode() + " status=" + c.getStatus());
        return summary(c, counts(), true);
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f) {
        Specification<ToolCategory> s = Specification.<ToolCategory>where(BaseSpecification.active())
                .and((r, q, cb) -> f.getStatus() == null ? cb.conjunction() : cb.equal(r.get("status"), f.getStatus()));
        if (f.getSearch() != null && !f.getSearch().isBlank()) {
            String p = "%" + f.getSearch().trim().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            s = s.and((r, q, cb) -> cb.or(cb.like(cb.lower(r.get("name")), p), cb.like(cb.lower(r.get("slug")), p),
                    cb.like(cb.lower(cb.coalesce(r.<String>get("description"), "")), p)));
        }
        Page<ToolCategory> page = categoryRepository.findAll(s, PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), "sortOrder", "ASC"));
        Map<UUID, int[]> counts = counts();
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(c -> summary(c, counts, true)).toList());
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    public CategorySummary createCategory(CategoryCreate r) {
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
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "CREATE", "TOOL_CATEGORY", c.getId().toString(), c.getCode());
        return summary(c, counts(), true);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true)
    })
    public void deleteCategory(UUID id) {
        ToolCategory c = categoryRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Category not found"));
        if (toolRepository.countByCategoryIdAndIsDeletedFalse(id) > 0) {
            throw BusinessException.conflict("This category still has tools. Delete its tools first.", "CATEGORY_NOT_EMPTY");
        }
        String former = c.getCode();
        String token = id.toString().replace("-", "");
        c.softDelete(securityUtils.getCurrentUser().getEmail());
        c.setCode("del_" + token.substring(0, 30)); // frees the unique code / slug for reuse
        c.setSlug("del-" + token.substring(0, 20));
        categoryRepository.save(c);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "DELETE", "TOOL_CATEGORY", id.toString(), former);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true),
            @CacheEvict(cacheNames = "featuredTools", allEntries = true)
    })
    public ToolSummary createTool(ToolCreate r) {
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
        t.setShortDescription(r.getShortDescription());
        t.setStrategy("CUSTOM");
        t.setStatus(ToolStatus.PLANNED); // a new tool is always "planned": only the processing service can make it usable
        t = toolRepository.save(t);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "CREATE", "TOOL", t.getId().toString(), t.getCode());
        return tool(t, workerClient.availableTools(), true);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true),
            @CacheEvict(cacheNames = "featuredTools", allEntries = true)
    })
    public void deleteTool(UUID id) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        String former = t.getCode();
        String token = id.toString().replace("-", "");
        t.softDelete(securityUtils.getCurrentUser().getEmail());
        t.setCode("del_" + token.substring(0, 30));
        t.setSlug("del-" + token.substring(0, 20));
        toolRepository.save(t);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "DELETE", "TOOL", id.toString(), former);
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

    private CategorySummary summary(ToolCategory c, Map<UUID, int[]> counts) { return summary(c, counts, false); }

    private CategorySummary summary(ToolCategory c, Map<UUID, int[]> counts, boolean admin) {
        int[] k = counts.getOrDefault(c.getId(), new int[]{0, 0});
        return new CategorySummary(c.getId(), c.getCode(), c.getName(), c.getSlug(), c.getIcon(), c.getDescription(), c.getStatus(),
                Math.max(c.getPlannedTools(), k[0]), k[1], c.getSeoTitle(), c.getSeoDescription(), c.getIntroContent(),
                admin ? c.getCreatedAt() : null, admin ? c.getUpdatedAt() : null, admin ? c.getCreatedBy() : null, admin ? c.getUpdatedBy() : null);
    }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail) { return tool(t, avail, false); }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin) {
        boolean usable = toolUsability.isPubliclyVisibleAndUsable(t, avail);
        return new ToolSummary(t.getId(), t.getCode(), t.getName(), t.getSlug(), t.getCategory().getSlug(), t.getCategory().getName(), t.getCategory().getIcon(),
                t.getShortDescription(), toolUsability.effectiveStrategy(t), toolUsability.effectiveEngineCode(t),
                t.getTier(), Boolean.TRUE.equals(t.getPremium()), t.getStatus(), usable, Boolean.TRUE.equals(t.getFeatured()),
                admin ? t.getCreatedAt() : null, admin ? t.getUpdatedAt() : null, admin ? t.getCreatedBy() : null, admin ? t.getUpdatedBy() : null);
    }

    private static String iso(java.time.LocalDateTime t) { return t == null ? null : t.toLocalDate().toString(); }
    private static int clamp(int n) { return Math.min(Math.max(n, 1), 50); }
}

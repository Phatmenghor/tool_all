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
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;

    // ───────────── public ─────────────

    @Override
    @Cacheable(cacheNames = "categories", sync = true)
    public List<CategorySummary> getCategories() {
        Map<UUID, int[]> counts = counts();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getStatus() != CategoryStatus.DISABLED).map(c -> summary(c, counts)).toList();
    }

    @Override
    public List<CategorySummary> getAllCategoriesForAdmin() {
        Map<UUID, int[]> counts = counts();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream().map(c -> summary(c, counts)).toList();
    }

    @Override
    @Cacheable(cacheNames = "categoryDetail", key = "#slug", sync = true)
    public CategoryDetail getCategory(String slug) {
        ToolCategory cat = categoryRepository.findBySlugAndIsDeletedFalse(slug)
                .filter(c -> c.getStatus() != CategoryStatus.DISABLED).orElseThrow(() -> BusinessException.notFound("Category not found"));
        Map<UUID, int[]> counts = counts();
        Map<String, Boolean> avail = workerClient.availableTools();
        List<ToolSummary> tools = toolRepository.findAllActive().stream().filter(t -> t.getCategory().getId().equals(cat.getId()))
                .map(t -> tool(t, avail)).toList();
        List<CategorySummary> related = categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> !c.getId().equals(cat.getId()) && c.getStatus() != CategoryStatus.DISABLED).limit(4).map(c -> summary(c, counts)).toList();
        return new CategoryDetail(summary(cat, counts), tools, related);
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin) {
        String sort = SORTABLE.contains(f.getSortBy()) ? f.getSortBy() : "sortOrder";
        String dir = "createdAt".equals(f.getSortBy()) ? f.getSortDirection() : ("ASC");
        Page<ToolDefinition> page = toolRepository.findAll(spec(f, admin), PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), sort, dir));
        Map<String, Boolean> avail = workerClient.availableTools();
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(t -> tool(t, avail)).toList());
    }

    private Specification<ToolDefinition> spec(ToolFilterRequest f, boolean admin) {
        Specification<ToolDefinition> s = Specification.<ToolDefinition>where(BaseSpecification.active())
                .and((r, q, cb) -> admin ? (f.getActive() == null ? cb.conjunction() : cb.equal(r.get("active"), f.getActive())) : cb.isTrue(r.get("active")));
        if (!admin) s = s.and((r, q, cb) -> cb.notEqual(r.get("category").get("status"), CategoryStatus.DISABLED));
        if (f.getCategorySlug() != null && !f.getCategorySlug().isBlank())
            s = s.and((r, q, cb) -> cb.equal(r.get("category").get("slug"), f.getCategorySlug()));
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
    @Cacheable(cacheNames = "toolDetail", key = "#categorySlug + ':' + #toolSlug", sync = true)
    public ToolDetail getTool(String categorySlug, String toolSlug) {
        ToolDefinition t = toolRepository.findByCategorySlugAndSlug(categorySlug, toolSlug)
                .filter(x -> x.getActive() && x.getCategory().getStatus() != CategoryStatus.DISABLED)
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        Map<String, Boolean> avail = workerClient.availableTools();
        JsonNode def;
        try {
            def = mapper.readTree(t.getDefinitionJson() == null ? "{}" : t.getDefinitionJson());
        } catch (Exception e) {
            def = mapper.createObjectNode();
        }
        Map<String, ToolDefinition> byCatSlug = toolRepository.findAllActive().stream()
                .filter(x -> x.getCategory().getId().equals(t.getCategory().getId())).collect(Collectors.toMap(ToolDefinition::getSlug, x -> x, (a, b) -> a));
        List<ToolSummary> related = Arrays.stream(Optional.ofNullable(t.getRelatedSlugs()).orElse("").split(","))
                .filter(s -> !s.isBlank()).map(byCatSlug::get).filter(Objects::nonNull).map(x -> tool(x, avail)).toList();
        String canonical = props.getSite().getPublicUrl() + "/tools/" + categorySlug + "/" + toolSlug;
        return new ToolDetail(tool(t, avail), def, t.getLimitations(), t.getSeoTitle(), t.getSeoDescription(), t.getKeywords(), canonical, t.getVersionLabel(), related);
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
        return toolRepository.findFeatured(PageRequest.of(0, clamp(limit))).stream().map(t -> tool(t, avail)).toList();
    }

    @Override
    public List<SitemapEntry> getSitemapEntries() {
        List<SitemapEntry> out = new ArrayList<>();
        for (ToolCategory c : categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc()) {
            if (c.getStatus() == CategoryStatus.DISABLED) continue;
            out.add(new SitemapEntry("/categories/" + c.getSlug(), iso(c.getUpdatedAt() != null ? c.getUpdatedAt() : c.getCreatedAt())));
        }
        for (ToolDefinition t : toolRepository.findAllActive()) {
            // PLANNED tools are visible as "coming soon" but must not be indexed as if they worked
            if (t.getCategory().getStatus() == CategoryStatus.DISABLED || !t.getStatus().isUsable()) continue;
            out.add(new SitemapEntry("/tools/" + t.getCategory().getSlug() + "/" + t.getSlug(), iso(t.getUpdatedAt() != null ? t.getUpdatedAt() : t.getCreatedAt())));
        }
        return out;
    }

    // ───────────── admin ─────────────

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "categoryDetail", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true),
            @CacheEvict(cacheNames = "featuredTools", allEntries = true)
    })
    public ToolSummary updateTool(UUID id, ToolAdminUpdate u) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (u.getStatus() != null) {
            if ((u.getStatus() == ToolStatus.READY || u.getStatus() == ToolStatus.TESTED || u.getStatus() == ToolStatus.IMPLEMENTED)
                    && !workerClient.availableTools().containsKey(t.getSlug())) {
                throw BusinessException.unprocessable("This tool has no processing implementation, so it cannot be marked " + u.getStatus());
            }
            t.setStatus(u.getStatus());
        }
        if (u.getActive() != null) t.setActive(u.getActive());
        if (u.getFeatured() != null) t.setFeatured(u.getFeatured());
        if (u.getPremium() != null) t.setPremium(u.getPremium());
        if (u.getTier() != null) t.setTier(u.getTier());
        if (u.getSeoTitle() != null) t.setSeoTitle(u.getSeoTitle());
        if (u.getSeoDescription() != null) t.setSeoDescription(u.getSeoDescription());
        if (u.getKeywords() != null) t.setKeywords(u.getKeywords());
        if (u.getLimitations() != null) t.setLimitations(u.getLimitations());
        toolRepository.save(t);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL", t.getId().toString(), t.getCode() + " status=" + t.getStatus() + " active=" + t.getActive());
        return tool(t, workerClient.availableTools());
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "categoryDetail", allEntries = true),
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
        return summary(c, counts());
    }

    // ───────────── mapping ─────────────

    private Map<UUID, int[]> counts() {
        Map<UUID, int[]> m = new HashMap<>();
        for (Object[] r : toolRepository.countsByCategory(USABLE)) m.put((UUID) r[0], new int[]{((Number) r[1]).intValue(), r[2] == null ? 0 : ((Number) r[2]).intValue()});
        return m;
    }

    private CategorySummary summary(ToolCategory c, Map<UUID, int[]> counts) {
        int[] k = counts.getOrDefault(c.getId(), new int[]{0, 0});
        return new CategorySummary(c.getId(), c.getCode(), c.getName(), c.getSlug(), c.getIcon(), c.getDescription(), c.getStatus(),
                Math.max(c.getPlannedTools(), k[0]), k[1], c.getSeoTitle(), c.getSeoDescription(), c.getIntroContent());
    }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail) {
        boolean usable = t.getStatus().isUsable() && t.getActive() && avail.getOrDefault(t.getSlug(), false);
        return new ToolSummary(t.getId(), t.getCode(), t.getName(), t.getSlug(), t.getCategory().getSlug(), t.getCategory().getName(), t.getCategory().getIcon(),
                t.getShortDescription(), t.getTier(), Boolean.TRUE.equals(t.getPremium()), t.getStatus(), usable, Boolean.TRUE.equals(t.getFeatured()));
    }

    private static String iso(java.time.LocalDateTime t) { return t == null ? null : t.toLocalDate().toString(); }
    private static int clamp(int n) { return Math.min(Math.max(n, 1), 50); }
}

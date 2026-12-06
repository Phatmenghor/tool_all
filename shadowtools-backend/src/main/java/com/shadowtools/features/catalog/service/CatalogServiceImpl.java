package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.models.CategoryTranslation;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.features.catalog.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolTranslationRepository;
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

    // ───────────── public ─────────────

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
        Page<ToolDefinition> page = toolRepository.findAll(spec(f, admin), PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), sort, dir));
        Map<String, Boolean> avail = workerClient.availableTools();
        Map<UUID, ToolTranslation> tt = admin ? Map.of() : toolTranslations(locale);
        Map<UUID, CategoryTranslation> ct = admin ? Map.of() : catTranslations(locale);
        return paginationMapper.toPaginationResponse(page, list -> list.stream().map(t -> tool(t, avail, admin, tt.get(t.getId()), ct.get(t.getCategory().getId()))).toList());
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
        if (Boolean.TRUE.equals(f.getUsableOnly())) s = s.and((r, q, cb) -> r.get("status").in(USABLE));
        if (f.getSearch() != null && !f.getSearch().isBlank()) {
            String p = "%" + f.getSearch().toLowerCase(Locale.ROOT).replace("%", "").replace("_", "") + "%";
            s = s.and((r, q, cb) -> cb.or(cb.like(cb.lower(r.get("name")), p), cb.like(cb.lower(r.get("shortDescription")), p),
                    cb.like(cb.lower(r.get("keywords")), p), cb.like(cb.lower(r.get("slug")), p)));
        }
        return s;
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
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    public ToolSummary updateTool(UUID id, ToolAdminUpdate u) {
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
        if (u.getStrategy() != null && !u.getStrategy().isBlank()) t.setStrategy(u.getStrategy().trim());
        if (u.getEngineCode() != null) t.setEngineCode(blankToNull(u.getEngineCode()));
        if (u.getLimitations() != null) t.setLimitations(blankToNull(u.getLimitations()));
        if (u.getVersionLabel() != null && !u.getVersionLabel().isBlank()) t.setVersionLabel(u.getVersionLabel().trim());
        if (u.getPublished() != null) t.setPublished(u.getPublished());
        if (u.getEnabled() != null) t.setEnabled(u.getEnabled());
        if (u.getActive() != null) t.setActive(u.getActive());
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
            if (u.getLimitations() != null) en.setLimitations(t.getLimitations());
            toolTranslationRepository.save(en);
        });
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL", t.getId().toString(), t.getCode() + " status=" + t.getStatus());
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
        Page<ToolCategory> page = categoryRepository.findAll(s, PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), f.getSortBy(), f.getSortDirection(), Set.of("createdAt", "updatedAt"), "sortOrder", "ASC"));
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
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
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
        t.setShortDescription(blankToNull(r.getShortDescription()));
        t.setStrategy(r.getStrategy() != null && !r.getStrategy().isBlank() ? r.getStrategy().trim() : "CUSTOM");
        t.setEngineCode(blankToNull(r.getEngineCode()));
        t.setLimitations(blankToNull(r.getLimitations()));
        t.setVersionLabel(r.getVersionLabel() != null && !r.getVersionLabel().isBlank() ? r.getVersionLabel().trim() : "1.0.0");
        t.setPublished(Boolean.TRUE.equals(r.getPublished()));
        t.setEnabled(r.getEnabled() == null || Boolean.TRUE.equals(r.getEnabled()));
        t.setActive(r.getActive() == null || Boolean.TRUE.equals(r.getActive()));
        if (r.getDefinition() != null) {
            t.setDefinitionJson(serializeDefinition(r.getDefinition()));
        }
        ToolStatus desiredStatus = r.getStatus() != null ? r.getStatus() : ToolStatus.PLANNED;
        if ((desiredStatus == ToolStatus.READY || desiredStatus == ToolStatus.TESTED || desiredStatus == ToolStatus.IMPLEMENTED)
                && !toolUsability.isEngineAvailable(t)) {
            throw BusinessException.unprocessable("This tool has no processing implementation, so it cannot be marked " + desiredStatus);
        }
        t.setStatus(desiredStatus);
        if (r.getTranslations() != null && r.getTranslations().en() != null) {
            ToolTranslationDto en = r.getTranslations().en();
            if (en.name() != null && en.name().trim().length() >= 2) t.setName(en.name().trim());
            if (en.shortDescription() != null) t.setShortDescription(blankToNull(en.shortDescription()));
            if (en.seoTitle() != null) t.setSeoTitle(blankToNull(en.seoTitle()));
            if (en.seoDescription() != null) t.setSeoDescription(blankToNull(en.seoDescription()));
            if (en.keywords() != null) t.setKeywords(blankToNull(en.keywords()));
            if (en.limitations() != null) t.setLimitations(blankToNull(en.limitations()));
        }
        t = toolRepository.saveAndFlush(t);
        if (r.getTranslations() != null) {
            if (r.getTranslations().en() != null) applyTranslation(t, "en", r.getTranslations().en());
            if (r.getTranslations().kh() != null) applyTranslation(t, "kh", r.getTranslations().kh());
        }
        if (r.getSections() != null && !r.getSections().isEmpty()) {
            for (ToolContentService.SectionDto sec : r.getSections()) {
                if (sec.titleEn() != null && !sec.titleEn().isBlank() && sec.sectionKey() != null && !sec.sectionKey().isBlank()) {
                    toolContentService.saveSection(t.getId(), sec);
                }
            }
        } else {
            toolContentSeeder.seedStarter(t);   // editable starter guide (EN + KH) from the first minute
        }
        if (r.getFaqs() != null && !r.getFaqs().isEmpty()) {
            for (ToolContentService.FaqItemDto faq : r.getFaqs()) {
                if (faq.questionEn() != null && !faq.questionEn().isBlank() && faq.answerHtmlEn() != null && !faq.answerHtmlEn().isBlank()) {
                    toolContentService.saveFaq(t.getId(), faq);
                }
            }
        }
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "CREATE", "TOOL", t.getId().toString(), t.getCode());
        return tool(t, workerClient.availableTools(), true);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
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

    @Override
    public Map<String, ToolTranslationDto> getToolTranslations(UUID toolId) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        ToolTranslationDto fallback = new ToolTranslationDto(t.getName(), t.getShortDescription(), null, t.getSeoTitle(), t.getSeoDescription(), t.getKeywords(), t.getLimitations());
        Map<String, ToolTranslationDto> out = new LinkedHashMap<>();
        out.put("en", toolTranslationRepository.findByToolIdAndLocale(toolId, "en").map(x -> toDto(x, t)).orElse(fallback));
        out.put("kh", toolTranslationRepository.findByToolIdAndLocale(toolId, "kh").map(x -> toDto(x, null)).orElse(new ToolTranslationDto(null, null, null, null, null, null, null)));
        return out;
    }

    private static ToolTranslationDto toDto(ToolTranslation x, ToolDefinition enFallback) {
        String lim = x.getLimitations() != null ? x.getLimitations() : (enFallback != null ? enFallback.getLimitations() : null);
        return new ToolTranslationDto(x.getName(), x.getShortDescription(), x.getDescription(), x.getSeoTitle(), x.getSeoDescription(), x.getKeywords(), lim);
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "categories", allEntries = true),
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdate u) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (u.en() != null) {
            applyTranslation(t, "en", u.en());
            // the English texts also live on the tool itself (public listing, SEO, search): keep both in step
            if (u.en().name() != null && u.en().name().trim().length() >= 2) t.setName(u.en().name().trim());
            if (u.en().shortDescription() != null) t.setShortDescription(blankToNull(u.en().shortDescription()));
            if (u.en().seoTitle() != null) t.setSeoTitle(blankToNull(u.en().seoTitle()));
            if (u.en().seoDescription() != null) t.setSeoDescription(blankToNull(u.en().seoDescription()));
            if (u.en().keywords() != null) t.setKeywords(blankToNull(u.en().keywords()));
            if (u.en().limitations() != null) t.setLimitations(blankToNull(u.en().limitations()));
            toolRepository.save(t);
        }
        if (u.kh() != null) applyTranslation(t, "kh", u.kh());
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL_TRANSLATIONS", t.getId().toString(), t.getCode());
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
        tr.setDescription(blankToNull(d.description()));
        tr.setSeoTitle(blankToNull(d.seoTitle()));
        tr.setSeoDescription(blankToNull(d.seoDescription()));
        tr.setKeywords(blankToNull(d.keywords()));
        tr.setLimitations(blankToNull(d.limitations()));
        tr.setNeedsReview(false);
        toolTranslationRepository.save(tr);
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    private String serializeDefinition(JsonNode definition) {
        if (definition == null || !definition.isObject()) throw BusinessException.badRequest("The definition must be a JSON object", "INVALID_DEFINITION", null);
        String json;
        try {
            json = mapper.writeValueAsString(definition);
        } catch (Exception e) {
            throw BusinessException.badRequest("The definition is not valid JSON", "INVALID_DEFINITION", null);
        }
        if (json.length() > 500_000) throw BusinessException.badRequest("The definition is too large", "INVALID_DEFINITION", null);
        return json;
    }

    @Override
    @Transactional
    @Caching(evict = {
            @CacheEvict(cacheNames = "toolDetail", allEntries = true),
            @CacheEvict(cacheNames = "popularTools", allEntries = true),
            @CacheEvict(cacheNames = "recentTools", allEntries = true)
    })
    public void updateToolDefinition(UUID toolId, JsonNode definition) {
        String json = serializeDefinition(definition);
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        t.setDefinitionJson(json);
        toolRepository.save(t);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "TOOL_DEFINITION", t.getId().toString(), t.getCode());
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
        int[] k = counts.getOrDefault(c.getId(), new int[]{0, 0});
        return new CategorySummary(
                c.getId(), c.getCode(),
                nonBlank(tr != null ? tr.getName() : null, c.getName()),
                c.getSlug(), c.getIcon(),
                nonBlank(tr != null ? tr.getDescription() : null, c.getDescription()),
                c.getStatus(),
                Math.max(c.getPlannedTools(), k[0]), k[1],
                nonBlank(tr != null ? tr.getSeoTitle() : null, c.getSeoTitle()),
                nonBlank(tr != null ? tr.getSeoDescription() : null, c.getSeoDescription()),
                nonBlank(tr != null ? tr.getIntroContent() : null, c.getIntroContent()),
                admin ? c.getCreatedAt() : null, admin ? c.getUpdatedAt() : null, admin ? c.getCreatedBy() : null, admin ? c.getUpdatedBy() : null);
    }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin) { return tool(t, avail, admin, null, null); }

    private ToolSummary tool(ToolDefinition t, Map<String, Boolean> avail, boolean admin, ToolTranslation tr, CategoryTranslation ctr) {
        boolean usable = toolUsability.isPubliclyVisibleAndUsable(t, avail);
        return new ToolSummary(
                t.getId(), t.getCode(),
                nonBlank(tr != null ? tr.getName() : null, t.getName()),
                t.getSlug(), t.getCategory().getSlug(),
                nonBlank(ctr != null ? ctr.getName() : null, t.getCategory().getName()),
                t.getCategory().getIcon(),
                nonBlank(tr != null ? tr.getShortDescription() : null, t.getShortDescription()),
                toolUsability.effectiveStrategy(t), toolUsability.effectiveEngineCode(t),
                t.getStatus(), usable,
                admin ? t.getCreatedAt() : null, admin ? t.getUpdatedAt() : null, admin ? t.getCreatedBy() : null, admin ? t.getUpdatedBy() : null);
    }

    private static String iso(java.time.LocalDateTime t) { return t == null ? null : t.toLocalDate().toString(); }
    private static int clamp(int n) { return Math.min(Math.max(n, 1), 50); }
}

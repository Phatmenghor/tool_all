package com.shadowtools.features.catalog.masterdata.service.impl;

import static com.shadowtools.shared.constants.CategoryConstants.LOCALE_EN;
import static com.shadowtools.shared.utils.OptionalText.nonBlank;
import static com.shadowtools.shared.constants.CategoryConstants.LOCALE_KH;
import static com.shadowtools.shared.constants.CategoryConstants.MAX_HIGHLIGHTED_TOOLS;
import static com.shadowtools.shared.constants.CategoryConstants.MIN_HIGHLIGHTED_TOOLS;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.component.CategoryTree;
import com.shadowtools.features.catalog.masterdata.component.CategoryEditor;
import com.shadowtools.features.catalog.masterdata.component.CategoryLookup;
import com.shadowtools.features.catalog.masterdata.dto.filter.CategoryNodeQuery;
import com.shadowtools.features.catalog.masterdata.dto.filter.CategoryQuery;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolLinkRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolMoveRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryCrumb;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryDetailResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryNodeResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryRedirectResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryTranslationDto;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolLinksResponse;
import com.shadowtools.features.catalog.masterdata.repository.CategorySlugRedirectRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolCategoryLinkRepository;
import java.util.LinkedHashMap;
import java.util.Set;
import com.shadowtools.features.catalog.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.catalog.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.catalog.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.catalog.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.catalog.masterdata.mapper.CategoryMapper;
import com.shadowtools.features.catalog.masterdata.models.CategoryTranslation;
import com.shadowtools.features.catalog.masterdata.models.ToolCategory;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.models.ToolTranslation;
import com.shadowtools.features.catalog.masterdata.repository.CategoryTranslationRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolTranslationRepository;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.features.catalog.masterdata.service.ToolTestMarkService;
import com.shadowtools.enums.ToolTestStatus;
import com.shadowtools.features.catalog.masterdata.component.ToolUsability;
import com.shadowtools.features.catalog.masterdata.specification.CategorySpecification;
import com.shadowtools.features.catalog.masterdata.specification.ToolSpecification;
import com.shadowtools.shared.constants.CacheNames;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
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

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/** Serves category reads and owns transaction and cache boundaries for category edits. */
@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryServiceImpl implements CategoryService {

    private final CategoryEditor editor;
    private final ToolTestMarkService testMarkService;
    private final CategoryTree categoryTree;
    private final ToolCategoryLinkRepository linkRepository;
    private final CategorySlugRedirectRepository redirectRepository;
    private final ToolCategoryRepository categoryRepository;
    private final CategoryLookup categoryLookup;
    private final ToolDefinitionRepository toolRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;
    private final ToolTranslationRepository toolTranslationRepository;
    private final PaginationMapper paginationMapper;
    private final ToolUsability toolUsability;
    private final ObjectMapper mapper;
    private final AppProperties props;
    private final CategoryMapper categoryMapper;

    // ───────────── public ─────────────

    @Override
    public List<CategorySummary> getTree(String locale) {
        CategoryTree.Snapshot snap = categoryTree.load();
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return snap.roots().stream()
                .filter(c -> isPublic(snap, c))
                .map(c -> publicTree(snap, c, ct))
                .toList();
    }

    private CategorySummary publicTree(
            CategoryTree.Snapshot snap, ToolCategory c, Map<UUID, CategoryTranslation> ct) {
        List<CategorySummary> kids =
                snap.children(c.getId()).stream()
                        .filter(k -> isPublic(snap, k))
                        .map(k -> publicTree(snap, k, ct))
                        .toList();
        return categoryMapper
                .toSummary(c, snap, false, ct)
                .toBuilder()
                .childCount(kids.size())
                .children(kids)
                .build();
    }

    /** Visible to the public: enabled along the whole path and holding at least one usable tool. */
    private boolean isPublic(CategoryTree.Snapshot snap, ToolCategory c) {
        return snap.isEnabled(c) && snap.counts(c.getId())[1] > 0;
    }

    @Override
    public List<CategorySummary> listCategories(CategoryQuery q, String locale) {
        CategoryTree.Snapshot snap = categoryTree.load();
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        String term = q.getSearch() == null ? "" : q.getSearch().trim().toLowerCase(Locale.ROOT);
        List<CategorySummary> out = new ArrayList<>();
        walk(
                snap,
                snap.roots(),
                c -> {
                    if (!isPublic(snap, c)) return false;
                    CategorySummary s = categoryMapper.toSummary(c, snap, false, ct);
                    boolean ok = q.getLevel() == null || s.getLevel() == q.getLevel();
                    if (ok && q.getParentSlug() != null && !q.getParentSlug().isBlank())
                        ok = q.getParentSlug().equals(s.getParentSlug());
                    if (ok && !term.isEmpty())
                        ok =
                                s.getName().toLowerCase(Locale.ROOT).contains(term)
                                        || s.getSlug().contains(term);
                    if (ok) out.add(s);
                    return true;
                });
        return out;
    }

    /** Depth-first walk in display order; the visitor returns false to skip a subtree. */
    private void walk(
            CategoryTree.Snapshot snap,
            List<ToolCategory> nodes,
            java.util.function.Predicate<ToolCategory> visit) {
        for (ToolCategory c : nodes) {
            if (visit.test(c)) walk(snap, snap.children(c.getId()), visit);
        }
    }

    @Override
    public CategoryNodeResponse getNode(CategoryNodeQuery q, String locale) {
        CategoryTree.Snapshot snap = categoryTree.load();
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        ToolCategory node = resolvePath(snap, q.getPath());
        Set<UUID> ids = snap.subtreeIds(node.getId());

        ToolFilterRequest f = new ToolFilterRequest();
        f.setSearch(q.getSearch());
        f.setStrategy(q.getStrategy());
        f.setFeatured(q.getFeatured());
        f.setPopular(q.getPopular());
        Specification<ToolDefinition> spec = ToolSpecification.filter(f, false, List.of(ids));
        Page<ToolDefinition> page = toolRepository.findAll(spec, nodePageable(q));
        ToolFilterRequest featuredFilter = new ToolFilterRequest();
        featuredFilter.setFeatured(true);
        List<ToolDefinition> featuredRows =
                toolRepository
                        .findAll(
                                ToolSpecification.filter(featuredFilter, false, List.of(ids)),
                                PageRequest.of(
                                        0,
                                        HIGHLIGHT_SIZE,
                                        Sort.by("subcategory.sortOrder", "sortOrder", "name")))
                        .getContent();
        List<ToolDefinition> popularRows =
                toolRepository
                        .findAll(
                                ToolSpecification.filter(new ToolFilterRequest(), false, List.of(ids)),
                                PageRequest.of(
                                        0,
                                        HIGHLIGHT_SIZE,
                                        Sort.by(
                                                        Sort.Order.desc("popularFlag"),
                                                        Sort.Order.desc("useCount"))
                                                .and(Sort.by("sortOrder", "name"))))
                        .getContent();

        List<ToolDefinition> shown = new ArrayList<>(page.getContent());
        shown.addAll(featuredRows);
        shown.addAll(popularRows);
        Map<UUID, ToolTranslation> tt = toolTranslations(locale, shown);
        PaginationResponse<ToolSummary> tools =
                paginationMapper.toPaginationResponse(
                        page,
                        list -> list.stream().map(t -> nodeTool(t, ids, tt, ct)).toList());
        List<ToolSummary> featured =
                featuredRows.stream().map(t -> nodeTool(t, ids, tt, ct)).toList();
        List<ToolSummary> popular =
                popularRows.stream().map(t -> nodeTool(t, ids, tt, ct)).toList();

        List<CategorySummary> children =
                snap.children(node.getId()).stream()
                        .filter(k -> isPublic(snap, k))
                        .map(k -> categoryMapper.toSummary(k, snap, false, ct))
                        .toList();
        ToolCategory parent = snap.parentOf(node);
        List<ToolCategory> siblings = parent == null ? snap.roots() : snap.children(parent.getId());
        List<CategorySummary> related =
                siblings.stream()
                        .filter(c -> !c.getId().equals(node.getId()) && isPublic(snap, c))
                        .limit(HIGHLIGHT_SIZE)
                        .map(c -> categoryMapper.toSummary(c, snap, false, ct))
                        .toList();
        return CategoryNodeResponse.builder()
                .node(categoryMapper.toSummary(node, snap, false, ct))
                .breadcrumbs(crumbs(snap, node, ct))
                .children(children)
                .tools(tools)
                .featuredTools(featured)
                .popularTools(popular)
                .relatedNodes(related)
                .build();
    }

    private static final int HIGHLIGHT_SIZE = 8;

    private static final Set<String> PUBLIC_TOOL_SORTS =
            Set.of("name", "slug", "createdAt", "sortOrder", "useCount", "popularFlag");

    private Pageable nodePageable(CategoryNodeQuery q) {
        String by = q.getSortBy() == null ? "" : q.getSortBy();
        Sort.Direction dir =
                "DESC".equalsIgnoreCase(q.getSortDirection()) ? Sort.Direction.DESC : Sort.Direction.ASC;
        Sort sort =
                switch (by) {
                    case "name", "useCount", "createdAt" -> Sort.by(dir, by);
                    default -> Sort.by("subcategory.sortOrder", "sortOrder", "name");
                };
        int size = Math.min(Math.max(q.getPageSize() == null ? 24 : q.getPageSize(), 1), 100);
        int no = Math.max(q.getPageNo() == null ? 1 : q.getPageNo(), 1);
        return PageRequest.of(no - 1, size, sort.and(Sort.by("id")));
    }

    private ToolSummary nodeTool(
            ToolDefinition t,
            Set<UUID> ids,
            Map<UUID, ToolTranslation> tt,
            Map<UUID, CategoryTranslation> ct) {
        boolean primaryInside =
                ids.contains(t.getCategory().getId())
                        || ids.contains(t.getSubcategory().getId());
        return categoryMapper.toSummary(t, false, tt.get(t.getId()), ct, primaryInside ? null : Boolean.TRUE);
    }

    /** Walks the slug path from the top category down; every step must be a real child. */
    private ToolCategory resolvePath(CategoryTree.Snapshot snap, List<String> path) {
        ToolCategory cur = null;
        for (String slug : path) {
            ToolCategory next = snap.bySlug(slug);
            boolean fits =
                    next != null
                            && (cur == null
                                    ? next.getLevel() == 0
                                    : next.getParent() != null
                                            && next.getParent().getId().equals(cur.getId()));
            if (!fits || !snap.isEnabled(next)) throw BusinessException.notFound("Category not found");
            cur = next;
        }
        if (cur == null || snap.counts(cur.getId())[1] == 0)
            throw BusinessException.notFound("Category not found");
        return cur;
    }

    private List<CategoryCrumb> crumbs(
            CategoryTree.Snapshot snap, ToolCategory node, Map<UUID, CategoryTranslation> ct) {
        List<CategoryCrumb> out = new ArrayList<>();
        List<String> slugs = new ArrayList<>();
        for (ToolCategory c : snap.chain(node)) {
            slugs.add(c.getSlug());
            out.add(
                    new CategoryCrumb(
                            CategoryMapper.localName(c, ct),
                            c.getSlug(),
                            String.join("/", slugs),
                            c.getLevel()));
        }
        return out;
    }

    @Override
    public List<CategoryRedirectResponse> getRedirects() {
        return redirectRepository.findByIsDeletedFalseOrderByOldSlugAsc().stream()
                .map(r -> new CategoryRedirectResponse(r.getOldSlug(), r.getNewPath()))
                .toList();
    }

    @Override
    public PaginationResponse<ToolSummary> searchTools(
            ToolFilterRequest f, boolean admin, String locale) {
        // Public callers may order only by display columns: an arbitrary property path would leak the
        // order of hidden columns (createdBy, status ...), join extra tables or fail with a 500.
        if (!admin && !PUBLIC_TOOL_SORTS.contains(f.getSortBy())) f.setSortBy("createdAt");
        Pageable base = PaginationUtils.createPageable(f);
        Pageable pageable =
                PageRequest.of(
                        base.getPageNumber(),
                        base.getPageSize(),
                        base.getSort().and(Sort.by(Sort.Direction.ASC, "id")));
        // Only a category filter needs the hierarchy; an unfiltered search skips it.
        boolean byNode =
                isSet(f.getCategorySlug()) || isSet(f.getSubcategorySlug());
        CategoryTree.Snapshot snap = byNode ? categoryTree.hierarchy() : null;
        List<Set<UUID>> nodeFilters = new ArrayList<>();
        addNodeFilter(nodeFilters, snap, f.getCategorySlug(), 0);
        addNodeFilter(nodeFilters, snap, f.getSubcategorySlug(), 1);
        Specification<ToolDefinition> spec = ToolSpecification.filter(f, admin, nodeFilters);
        // The admin list pages through every tool, so it leaves the large JSON columns in the database.
        Page<ToolDefinition> page =
                admin
                        ? toolRepository.findListPage(spec, pageable)
                        : toolRepository.findAll(spec, pageable);
        Map<UUID, ToolTranslation> tt =
                admin ? Map.of() : toolTranslations(locale, page.getContent());
        Map<UUID, CategoryTranslation> ct = admin ? Map.of() : catTranslations(locale);
        Set<UUID> marked =
                admin
                        ? testMarkService.markedAmong(
                                page.getContent().stream().map(ToolDefinition::getId).toList())
                        : Set.of();
        return paginationMapper.toPaginationResponse(
                page,
                list ->
                        list.stream()
                                .map(
                                        t -> {
                                            ToolSummary s = tool(t, admin, tt.get(t.getId()), ct);
                                            return admin ? withTestStatus(s, marked) : s;
                                        })
                                .toList());
    }

    private static ToolSummary withTestStatus(ToolSummary s, Set<UUID> marked) {
        return s.toBuilder()
                .testStatus(
                        marked.contains(s.getId())
                                ? ToolTestStatus.SUCCESS
                                : ToolTestStatus.PENDING)
                .build();
    }

    /** A slug of the wrong level or an unknown slug matches nothing (empty id set). */
    private static boolean isSet(String slug) {
        return slug != null && !slug.isBlank();
    }

    private void addNodeFilter(
            List<Set<UUID>> filters, CategoryTree.Snapshot snap, String slug, int level) {
        if (!isSet(slug)) return;
        ToolCategory n = snap.bySlug(slug);
        filters.add(n == null || n.getLevel() != level ? Set.of() : snap.subtreeIds(n.getId()));
    }

    @Override
    @Cacheable(cacheNames = CacheNames.TOOL_DETAIL, key = "#slug + ':' + #locale", sync = true)
    public ToolDetail getTool(String slug, String locale) {
        ToolDefinition t =
                categoryLookup
                        .firstBySlug(slug)
                        .filter(x -> toolUsability.isPubliclyConfigured(x))
                        .orElseThrow(CategoryLookup::toolNotFound);
        return buildToolDetail(t, slug, locale);
    }

    @Override
    public ToolDetail getToolForAdmin(String slug, String locale) {
        // deliberately NO active / enabled / published / archived / category / status filter: staff
        // may preview anything that is not deleted
        ToolDefinition t = categoryLookup.requirePreviewTool(slug);
        return buildToolDetail(t, slug, locale);
    }

    private ToolDetail buildToolDetail(
            ToolDefinition t, String slug, String locale) {
        Map<UUID, ToolTranslation> tt = toolTranslations(locale, List.of(t));
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        CategoryTree.Snapshot snap = categoryTree.load();
        JsonNode def = readDefinition(t);
        JsonNode presetOptions = readPresetOptions(t);
        String presetOfSlug = t.getPresetOf() != null ? t.getPresetOf().getSlug() : null;
        List<ToolSummary> related = relatedTools(t, locale, ct);
        String canonical = props.getSite().getPublicUrl() + "/" + slug;
        ToolTranslation tr = tt.get(t.getId());
        String seoTitle = nonBlank(tr != null ? tr.getSeoTitle() : null, t.getSeoTitle());
        String seoDesc =
                nonBlank(tr != null ? tr.getSeoDescription() : null, t.getSeoDescription());
        String kw = nonBlank(tr != null ? tr.getKeywords() : null, t.getKeywords());
        String limitations = nonBlank(tr != null ? tr.getLimitations() : null, t.getLimitations());
        return new ToolDetail(
                tool(t, false, tr, ct),
                def,
                limitations,
                seoTitle,
                seoDesc,
                kw,
                canonical,
                t.getVersionLabel(),
                presetOfSlug,
                presetOptions,
                related,
                crumbs(snap, t.getSubcategory(), ct),
                linkRepository.findByToolIdAndIsDeletedFalse(t.getId()).stream()
                        .map(l -> categoryMapper.toSummary(l.getCategory(), snap, false, ct))
                        .toList());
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
            String locale,
            Map<UUID, CategoryTranslation> ct) {
        List<String> slugs =
                Arrays.stream(Optional.ofNullable(t.getRelatedSlugs()).orElse("").split(","))
                        .map(String::trim)
                        .filter(s -> !s.isBlank())
                        .toList();
        if (slugs.isEmpty()) return List.of();
        Map<String, ToolDefinition> bySlug =
                toolRepository.findBySlugInAndIsDeletedFalseAndActiveTrue(slugs).stream()
                        .filter(x -> toolUsability.isPubliclyVisibleAndUsable(x))
                        .collect(Collectors.toMap(ToolDefinition::getSlug, x -> x, (a, b) -> a));
        Map<UUID, ToolTranslation> tt = toolTranslations(locale, bySlug.values());
        return slugs.stream()
                .map(bySlug::get)
                .filter(Objects::nonNull)
                .map(x -> tool(x, false, tt.get(x.getId()), ct))
                .toList();
    }

    @Override
    @Cacheable(cacheNames = CacheNames.POPULAR_TOOLS, key = "#limit + ':' + #locale", sync = true)
    public List<ToolSummary> getPopular(int limit, String locale) {
        List<ToolDefinition> rows =
                toolRepository.findPopular(ToolSpecification.USABLE, PageRequest.of(0, clamp(limit)));
        Map<UUID, ToolTranslation> tt = toolTranslations(locale, rows);
        Map<UUID, CategoryTranslation> ct = catTranslations(locale);
        return rows.stream()
                .map(t -> tool(t, false, tt.get(t.getId()), ct))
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
        CategoryTree.Snapshot snap = categoryTree.load();
        walk(
                snap,
                snap.roots(),
                c -> {
                    if (!isPublic(snap, c)) return false;
                    out.add(
                            new SitemapEntryResponse(
                                    "/categories/" + snap.path(c),
                                    iso(c.getUpdatedAt() != null ? c.getUpdatedAt() : c.getCreatedAt())));
                    return true;
                });
        return out;
    }

    // ───────────── admin: nodes ─────────────

    @Override
    public List<CategorySummary> getAdminTree() {
        CategoryTree.Snapshot snap = categoryTree.load();
        return snap.roots().stream().map(c -> adminTree(snap, c)).toList();
    }

    private CategorySummary adminTree(CategoryTree.Snapshot snap, ToolCategory c) {
        List<CategorySummary> kids =
                snap.children(c.getId()).stream().map(k -> adminTree(snap, k)).toList();
        return categoryMapper.toSummary(c, snap, true, null).toBuilder().children(kids).build();
    }

    @Override
    public PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f) {
        Specification<ToolCategory> s = CategorySpecification.filter(f);
        Pageable base = PaginationUtils.createPageable(f);
        // name and id break ties: seeded rows share a creation time, and pages must not overlap
        Pageable pageable =
                PageRequest.of(
                        base.getPageNumber(), base.getPageSize(), base.getSort().and(Sort.by("name", "id")));
        Page<ToolCategory> page = categoryRepository.findAll(s, pageable);
        CategoryTree.Snapshot snap = categoryTree.load();
        return paginationMapper.toPaginationResponse(
                page,
                list -> list.stream().map(c -> categoryMapper.toSummary(c, snap, true, null)).toList());
    }

    @Override
    public CategoryDetailResponse getCategoryById(UUID id) {
        ToolCategory c =
                categoryRepository
                        .findByIdAndIsDeletedFalse(id)
                        .orElseThrow(() -> BusinessException.notFound("Category not found"));
        Map<String, CategoryTranslationDto> tr = new LinkedHashMap<>();
        for (String loc : List.of(LOCALE_EN, LOCALE_KH)) {
            tr.put(
                    loc,
                    categoryTranslationRepository
                            .findByCategoryIdAndLocale(id, loc)
                            .map(
                                    x ->
                                            new CategoryTranslationDto(
                                                    x.getName(),
                                                    x.getDescription(),
                                                    x.getSeoTitle(),
                                                    x.getSeoDescription(),
                                                    x.getIntroContent()))
                            .orElse(new CategoryTranslationDto()));
        }
        return new CategoryDetailResponse(
                categoryMapper.toSummary(c, categoryTree.load(), true, null), tr);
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
    public CategorySummary updateCategory(CategoryUpdateRequest u) {
        return editor.updateCategory(u);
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
            })
    @Override
    public ToolSummary moveTool(ToolMoveRequest r) {
        return editor.moveTool(r);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
            })
    @Override
    public ToolLinksResponse linkTool(ToolLinkRequest r) {
        return new ToolLinksResponse(r.getToolId(), editor.link(r));
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
            })
    @Override
    public ToolLinksResponse unlinkTool(ToolLinkRequest r) {
        return new ToolLinksResponse(r.getToolId(), editor.unlink(r));
    }

    // ───────────── admin: tools ─────────────

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
            })
    @Override
    public ToolSummary updateTool(UUID id, ToolUpdateRequest u) {
        return editor.updateTool(id, u);
    }

    @Transactional
    @Caching(
            evict = {
                @CacheEvict(cacheNames = CacheNames.CATEGORIES, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.TOOL_DETAIL, allEntries = true),
                @CacheEvict(cacheNames = CacheNames.POPULAR_TOOLS, allEntries = true),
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
            })
    @Override
    public void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u) {
        editor.updateToolTranslations(toolId, u);
    }

    // ───────────── mapping ─────────────

    private Map<UUID, CategoryTranslation> catTranslations(String locale) {
        if (!LOCALE_KH.equals(locale)) return Map.of();
        return categoryTranslationRepository.findByLocale(LOCALE_KH).stream()
                .collect(Collectors.toMap(ct -> ct.getCategory().getId(), ct -> ct, (a, b) -> a));
    }

    /** Only the rendered tools' rows: there are thousands of translations, so never load a whole locale. */
    private Map<UUID, ToolTranslation> toolTranslations(
            String locale, Collection<ToolDefinition> tools) {
        if (!LOCALE_KH.equals(locale) || tools.isEmpty()) return Map.of();
        return toolTranslationRepository
                .findByLocaleAndToolIdIn(
                        LOCALE_KH, tools.stream().map(ToolDefinition::getId).toList())
                .stream()
                .collect(Collectors.toMap(tt -> tt.getTool().getId(), tt -> tt, (x, y) -> x));
    }

    private ToolSummary tool(
            ToolDefinition t,
            boolean admin,
            ToolTranslation tr,
            Map<UUID, CategoryTranslation> ct) {
        return categoryMapper.toSummary(t, admin, tr, ct);
    }

    private static String iso(LocalDateTime t) {
        return t == null ? null : t.toLocalDate().toString();
    }

    private static int clamp(int n) {
        return Math.min(Math.max(n, MIN_HIGHLIGHTED_TOOLS), MAX_HIGHLIGHTED_TOOLS);
    }
}

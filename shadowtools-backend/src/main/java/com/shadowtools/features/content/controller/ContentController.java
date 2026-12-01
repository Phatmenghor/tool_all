package com.shadowtools.features.content.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.content.models.BlogPost;
import com.shadowtools.features.content.models.SiteSetting;
import com.shadowtools.features.content.repository.BlogPostRepository;
import com.shadowtools.features.content.repository.SiteSettingRepository;
import com.shadowtools.features.content.service.ContentCacheService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.aop.Audited;
import com.shadowtools.shared.constants.RoleConstants;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.BaseFilterRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import com.shadowtools.shared.utils.SlugUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Blog (public read, staff write) and site settings (ad slots, announcement). */
@RestController
@RequiredArgsConstructor
@Validated
@Transactional
public class ContentController {

    /** Only these settings are exposed to anonymous visitors. */
    private static final Set<String> PUBLIC_KEYS = Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private final BlogPostRepository blogRepository;
    private final SiteSettingRepository settingRepository;
    private final ContentCacheService contentCacheService;
    private final PaginationMapper paginationMapper;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;

    @Data
    public static class BlogRequest {
        @NotBlank @Size(max = 255) private String title;
        @Size(max = 500) private String summary;
        @NotBlank @Size(max = 200_000) private String body;
        private String status = "DRAFT";
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 400) private String relatedToolSlugs;
    }

    public record BlogSummary(UUID id, String slug, String title, String summary, String status, LocalDateTime publishedAt) {}
    public record BlogDetail(UUID id, String slug, String title, String summary, String body, String status, LocalDateTime publishedAt, String seoTitle, String seoDescription, String relatedToolSlugs) {}
    public record FaqDto(UUID id, String pageKey, String question, String answer, int sortOrder) {}

    @Data
    public static class SettingUpdateRequest {
        @Size(max = 2000, message = "Value is too long")
        private String value;
    }

    // ── public ──
    @GetMapping("/api/v1/public/blog")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<PaginationResponse<BlogSummary>>> publicList(
            @RequestParam(defaultValue = "1") @Min(1) @Max(1000) int pageNo,
            @RequestParam(defaultValue = "12") @Min(1) @Max(50) int pageSize,
            @RequestParam(required = false) @Size(max = 100) String tool) {
        if (tool != null && !tool.isBlank()) {
            // related articles for a tool page: exact slug match inside the comma separated list (blog volume is small)
            List<BlogSummary> matches = blogRepository.findByIsDeletedFalseAndStatus("PUBLISHED", PaginationUtils.createPageable(1, 100, "publishedAt", "DESC")).getContent().stream()
                    .filter(p -> p.getRelatedToolSlugs() != null && java.util.Arrays.stream(p.getRelatedToolSlugs().split(",")).map(String::trim).anyMatch(tool::equals))
                    .limit(Math.min(pageSize, 50)).map(this::summary).toList();
            return ResponseEntity.ok(ApiResponse.success("Posts retrieved successfully", PaginationResponse.<BlogSummary>builder().content(matches).pageNo(1).pageSize(matches.size())
                    .totalElements(matches.size()).totalPages(1).first(true).last(true).hasNext(false).hasPrevious(false).build()));
        }
        var page = blogRepository.findByIsDeletedFalseAndStatus("PUBLISHED", PaginationUtils.createPageable(pageNo, Math.min(pageSize, 50), "publishedAt", "DESC"));
        return ResponseEntity.ok(ApiResponse.success("Posts retrieved successfully", paginationMapper.toPaginationResponse(page, l -> l.stream().map(this::summary).toList())));
    }

    @GetMapping("/api/v1/public/blog/{slug}")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<BlogDetail>> publicGet(@PathVariable String slug) {
        return ResponseEntity.ok(ApiResponse.success("Post retrieved successfully", contentCacheService.getPublishedPost(slug)));
    }

    @GetMapping("/api/v1/public/settings")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<Map<String, String>>> publicSettings() {
        return ResponseEntity.ok(ApiResponse.success("Settings retrieved successfully", contentCacheService.getPublicSettings()));
    }

    @GetMapping("/api/v1/public/faqs")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<FaqDto>>> publicFaqs(
            @RequestParam(defaultValue = "general") @Pattern(regexp = "^[a-z0-9_-]{1,40}$") String page) {
        return ResponseEntity.ok(ApiResponse.success("FAQs retrieved successfully", contentCacheService.getFaqs(page)));
    }

    @Data
    public static class BlogFilterRequest extends BaseFilterRequest {}

    // ── admin: blog ──
    @PostMapping("/api/v1/admin/blog/all")
    @PreAuthorize(RoleConstants.STAFF)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<PaginationResponse<BlogSummary>>> adminList(@Valid @RequestBody(required = false) BlogFilterRequest paging) {
        int pageNo = paging == null || paging.getPageNo() == null ? 1 : paging.getPageNo();
        int pageSize = paging == null || paging.getPageSize() == null ? 15 : paging.getPageSize();
        var page = blogRepository.findByIsDeletedFalse(PaginationUtils.createPageable(pageNo, pageSize, "createdAt", "DESC"));
        return ResponseEntity.ok(ApiResponse.success("Posts retrieved successfully", paginationMapper.toPaginationResponse(page, l -> l.stream().map(this::summary).toList())));
    }

    @GetMapping("/api/v1/admin/blog/{id}")
    @PreAuthorize(RoleConstants.STAFF)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<BlogDetail>> adminGet(@PathVariable UUID id) {
        return ResponseEntity.ok(ApiResponse.success("Post retrieved successfully", detail(find(id))));
    }

    @PostMapping("/api/v1/admin/blog")
    @PreAuthorize(RoleConstants.STAFF)
    public ResponseEntity<ApiResponse<BlogDetail>> create(@Valid @RequestBody BlogRequest r) {
        BlogPost p = new BlogPost();
        p.setSlug(SlugUtils.uniqueSlug(r.getTitle(), blogRepository::existsBySlug));
        apply(p, r);
        p = blogRepository.save(p);   // versioned entities are merged: use the returned instance (it carries the generated id)
        audit("CREATE", p);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Post created successfully", detail(p)));
    }

    @PutMapping("/api/v1/admin/blog/{id}")
    @PreAuthorize(RoleConstants.STAFF)
    public ResponseEntity<ApiResponse<BlogDetail>> update(@PathVariable UUID id, @Valid @RequestBody BlogRequest r) {
        BlogPost p = find(id);
        apply(p, r);
        p = blogRepository.save(p);
        contentCacheService.evictBlogPost(p.getSlug());
        audit("UPDATE", p);
        return ResponseEntity.ok(ApiResponse.success("Post updated successfully", detail(p)));
    }

    @DeleteMapping("/api/v1/admin/blog/{id}")
    @PreAuthorize(RoleConstants.STAFF)
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        BlogPost p = find(id);
        p.softDelete();
        blogRepository.save(p);
        contentCacheService.evictBlogPost(p.getSlug());
        audit("DELETE", p);
        return ResponseEntity.ok(ApiResponse.success("Post deleted successfully"));
    }

    // ── admin: settings ──
    @GetMapping("/api/v1/admin/settings")
    @PreAuthorize(RoleConstants.ADMIN_ONLY)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<SiteSetting>>> settings() {
        return ResponseEntity.ok(ApiResponse.success("Settings retrieved successfully", settingRepository.findAll()));
    }

    @PutMapping("/api/v1/admin/settings/{key}")
    @PreAuthorize(RoleConstants.ADMIN_ONLY)
    @Audited(action = "UPDATE", entityType = "SETTING", details = "changed")
    public ResponseEntity<ApiResponse<SiteSetting>> updateSetting(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9._-]+$") @Size(max = 100) String key,
            @Valid @RequestBody SettingUpdateRequest body) {
        SiteSetting s = settingRepository.findByKey(key).orElseThrow(() -> BusinessException.notFound("Setting not found"));
        s.setValue(body.getValue());
        settingRepository.save(s);
        contentCacheService.evictPublicSettings();
        return ResponseEntity.ok(ApiResponse.success("Setting updated successfully", s));
    }

    private void apply(BlogPost p, BlogRequest r) {
        if (!Set.of("DRAFT", "PUBLISHED").contains(r.getStatus())) throw BusinessException.badRequest("Status must be DRAFT or PUBLISHED");
        p.setTitle(r.getTitle());
        if (r.getSummary() != null) p.setSummary(r.getSummary());
        p.setBody(r.getBody());
        if (r.getSeoTitle() != null) p.setSeoTitle(r.getSeoTitle());
        if (r.getSeoDescription() != null) p.setSeoDescription(r.getSeoDescription());
        if (r.getRelatedToolSlugs() != null) p.setRelatedToolSlugs(r.getRelatedToolSlugs());
        if ("PUBLISHED".equals(r.getStatus()) && p.getPublishedAt() == null) p.setPublishedAt(LocalDateTime.now());
        p.setStatus(r.getStatus());
    }

    private BlogPost find(UUID id) {
        return blogRepository.findByIdAndIsDeletedFalse(id).orElseThrow(() -> BusinessException.notFound("Post not found"));
    }

    private BlogSummary summary(BlogPost p) { return new BlogSummary(p.getId(), p.getSlug(), p.getTitle(), p.getSummary(), p.getStatus(), p.getPublishedAt()); }

    private BlogDetail detail(BlogPost p) {
        return new BlogDetail(p.getId(), p.getSlug(), p.getTitle(), p.getSummary(), p.getBody(), p.getStatus(), p.getPublishedAt(), p.getSeoTitle(), p.getSeoDescription(), p.getRelatedToolSlugs());
    }

    private void audit(String action, BlogPost p) {
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), action, "BLOG_POST", p.getId() == null ? null : p.getId().toString(), p.getTitle());
    }
}

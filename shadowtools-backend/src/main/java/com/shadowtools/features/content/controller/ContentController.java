package com.shadowtools.features.content.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.content.models.SiteSetting;
import com.shadowtools.features.content.repository.SiteSettingRepository;
import com.shadowtools.features.content.service.ContentCacheService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.aop.Audited;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.BaseFilterRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import jakarta.validation.Valid;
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

import java.util.Map;
import java.util.Set;

/** Site settings (ad slots, announcement). */
@RestController
@RequiredArgsConstructor
@Validated
@Transactional
public class ContentController {

    /** Only these settings are exposed to anonymous visitors. */
    private static final Set<String> PUBLIC_KEYS = Set.of("ads.enabled", "ads.slot.header", "ads.slot.sidebar", "site.announcement");

    private final SiteSettingRepository settingRepository;
    private final ContentCacheService contentCacheService;
    private final PaginationMapper paginationMapper;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;


    @Data
    public static class SettingUpdateRequest {
        @Size(max = 2000, message = "Value is too long")
        private String value;
        @Size(max = 255, message = "Description is too long")
        private String description;
    }

    @Data
    public static class SettingCreateRequest {
        @NotBlank @Size(max = 100) @Pattern(regexp = "^[a-z0-9._-]+$", message = "Key: lowercase letters, digits, dot, dash, underscore")
        private String key;
        @Size(max = 2000, message = "Value is too long")
        private String value;
        @Size(max = 255, message = "Description is too long")
        private String description;
    }

    // ── public ──
    @GetMapping("/api/v1/public/settings")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<Map<String, String>>> publicSettings() {
        return ResponseEntity.ok(ApiResponse.success("Settings retrieved successfully", contentCacheService.getPublicSettings()));
    }

    // ── admin: settings ──
    @PutMapping("/api/v1/admin/settings/{key}")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "UPDATE", entityType = "SETTING", details = "changed")
    public ResponseEntity<ApiResponse<SiteSetting>> updateSetting(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9._-]+$") @Size(max = 100) String key,
            @Valid @RequestBody SettingUpdateRequest body) {
        SiteSetting s = settingRepository.findByKey(key).orElseThrow(() -> BusinessException.notFound("Setting not found"));
        s.setValue(body.getValue());
        if (body.getDescription() != null) s.setDescription(body.getDescription());
        settingRepository.save(s);
        contentCacheService.evictPublicSettings();
        return ResponseEntity.ok(ApiResponse.success("Setting updated successfully", s));
    }

    @lombok.EqualsAndHashCode(callSuper = true)
    @Data
    public static class SettingFilterRequest extends com.shadowtools.shared.dto.BaseFilterRequest {}

    @PostMapping("/api/v1/admin/settings/all")
    @PreAuthorize(Access.ADMIN)
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<PaginationResponse<SiteSetting>>> searchSettings(@Valid @RequestBody SettingFilterRequest f) {
        String q = "%" + (f.getSearch() == null ? "" : f.getSearch().trim().toLowerCase().replace("%", "").replace("_", "")) + "%";
        var page = settingRepository.search(q, PaginationUtils.createPageable(f.getPageNo(), f.getPageSize(), f.getSortBy(), f.getSortDirection(), java.util.Set.of("createdAt", "updatedAt"), "key", "ASC"));
        return ResponseEntity.ok(ApiResponse.success("Settings retrieved successfully", PaginationResponse.<SiteSetting>builder()
                .content(page.getContent()).pageNo(f.getPageNo()).pageSize(f.getPageSize()).totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages()).first(page.isFirst()).last(page.isLast()).hasNext(page.hasNext()).hasPrevious(page.hasPrevious()).build()));
    }

    @PostMapping("/api/v1/admin/settings")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "CREATE", entityType = "SETTING", details = "created")
    public ResponseEntity<ApiResponse<SiteSetting>> createSetting(@Valid @RequestBody SettingCreateRequest body) {
        if (settingRepository.findByKey(body.getKey()).isPresent()) throw BusinessException.conflict("A setting with this key already exists", "KEY_TAKEN");
        SiteSetting s = new SiteSetting();
        s.setKey(body.getKey());
        s.setValue(body.getValue());
        s.setDescription(body.getDescription());
        s = settingRepository.save(s);
        contentCacheService.evictPublicSettings();
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(ApiResponse.success("Setting created successfully", s));
    }

    @DeleteMapping("/api/v1/admin/settings/{key}")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "DELETE", entityType = "SETTING", details = "deleted")
    public ResponseEntity<ApiResponse<Void>> deleteSetting(@PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9._-]+$") @Size(max = 100) String key) {
        SiteSetting s = settingRepository.findByKey(key).orElseThrow(() -> BusinessException.notFound("Setting not found"));
        settingRepository.delete(s);
        contentCacheService.evictPublicSettings();
        return ResponseEntity.ok(ApiResponse.success("Setting deleted successfully"));
    }
}

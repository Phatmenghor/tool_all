package com.shadowtools.features.admin.controller;

import com.shadowtools.features.admin.dto.SettingDtos;
import com.shadowtools.features.admin.dto.SettingDtos.SettingCreateRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingFilterRequest;
import com.shadowtools.features.admin.dto.SettingDtos.SettingResponse;
import com.shadowtools.features.admin.dto.SettingDtos.SettingUpdateRequest;
import com.shadowtools.features.admin.service.SettingService;
import com.shadowtools.shared.aop.Audited;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Exposes public configuration and administrator setting edits. */
@RestController
@RequiredArgsConstructor
@Validated
public class SettingController {

    private final SettingService settingService;

    // ── public ──
    @GetMapping("/api/v1/public/settings")
    public ResponseEntity<ApiResponse<Map<String, String>>> publicSettings() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Settings retrieved successfully", settingService.getPublicSettings()));
    }

    // ── admin: settings ──
    @PostMapping("/api/v1/admin/settings/all")
    @PreAuthorize(Access.ADMIN)
    public ResponseEntity<ApiResponse<PaginationResponse<SettingResponse>>> searchSettings(
            @Valid @RequestBody SettingFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Settings retrieved successfully", settingService.search(filter)));
    }

    @PostMapping("/api/v1/admin/settings")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "CREATE", entityType = "SETTING", details = "created")
    public ResponseEntity<ApiResponse<SettingResponse>> createSetting(
            @Valid @RequestBody SettingCreateRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Setting created successfully", settingService.create(body)));
    }

    @PutMapping("/api/v1/admin/settings/{key}")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "UPDATE", entityType = "SETTING", details = "changed")
    public ResponseEntity<ApiResponse<SettingResponse>> updateSetting(
            @PathVariable
                    @NotBlank
                    @Size(max = SettingDtos.MAX_KEY_LENGTH)
                    @Pattern(regexp = SettingDtos.KEY_PATTERN)
                    String key,
            @Valid @RequestBody SettingUpdateRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Setting updated successfully", settingService.update(key, body)));
    }

    @DeleteMapping("/api/v1/admin/settings/{key}")
    @PreAuthorize(Access.ADMIN)
    @Audited(action = "DELETE", entityType = "SETTING", details = "deleted")
    public ResponseEntity<ApiResponse<Void>> deleteSetting(
            @PathVariable
                    @NotBlank
                    @Size(max = SettingDtos.MAX_KEY_LENGTH)
                    @Pattern(regexp = SettingDtos.KEY_PATTERN)
                    String key) {
        settingService.delete(key);
        return ResponseEntity.ok(ApiResponse.success("Setting deleted successfully"));
    }
}

package com.shadowtools.features.platform.settings.controller;

import com.shadowtools.features.platform.settings.constant.SettingsPaths;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.platform.settings.dto.request.SettingCreateRequest;
import com.shadowtools.features.platform.settings.dto.response.SettingResponse;
import com.shadowtools.features.platform.settings.dto.request.SettingUpdateRequest;
import com.shadowtools.features.platform.settings.service.SettingService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Exposes public configuration and administrator setting edits. */
@RestController
@RequiredArgsConstructor
@Validated
public class SettingController {

    private final SettingService settingService;

    // ── public ──
    @GetMapping(SettingsPaths.PUBLIC)
    public ResponseEntity<ApiResponse<Map<String, String>>> publicSettings() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Settings retrieved successfully", settingService.getPublicSettings()));
    }

    // ── admin: settings ──
    @PostMapping(SettingsPaths.ADMIN_ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<SettingResponse>>> searchSettings(
            @Valid @RequestBody SearchFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Settings retrieved successfully", settingService.search(filter)));
    }

    @PostMapping(SettingsPaths.ADMIN)
    public ResponseEntity<ApiResponse<SettingResponse>> createSetting(
            @Valid @RequestBody SettingCreateRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Setting created successfully", settingService.create(body)));
    }

    @PutMapping(SettingsPaths.ADMIN_BY_KEY)
    public ResponseEntity<ApiResponse<SettingResponse>> updateSetting(
            @PathVariable
                    @NotBlank
                    @Size(max = 100)
                    @Pattern(regexp = "^[a-z0-9._-]+$")
                    String key,
            @Valid @RequestBody SettingUpdateRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Setting updated successfully", settingService.update(key, body)));
    }

    @DeleteMapping(SettingsPaths.ADMIN_BY_KEY)
    public ResponseEntity<ApiResponse<Void>> deleteSetting(
            @PathVariable
                    @NotBlank
                    @Size(max = 100)
                    @Pattern(regexp = "^[a-z0-9._-]+$")
                    String key) {
        settingService.delete(key);
        return ResponseEntity.ok(ApiResponse.success("Setting deleted successfully"));
    }
}

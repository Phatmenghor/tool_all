package com.resourcestorage.features.projectkey.controller;

import com.resourcestorage.features.projectkey.dto.filter.ProjectKeyFilterRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyRequest;
import com.resourcestorage.features.projectkey.dto.request.ProjectKeyUpdateRequest;
import com.resourcestorage.features.projectkey.dto.response.ProjectKeyResponse;
import com.resourcestorage.features.projectkey.service.ProjectKeyService;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.shared.constant.ApiPaths;
import com.resourcestorage.shared.dto.ApiResponse;
import com.resourcestorage.shared.dto.PaginationResponse;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Operator API for project credentials (needs the admin login). */
@RestController
@RequiredArgsConstructor
@RequestMapping(ApiPaths.ADMIN_PROJECTS)
@SecurityRequirement(name = "adminLogin")
public class ProjectKeyController {

    private final ProjectKeyService projects;

    @GetMapping
    public ResponseEntity<ApiResponse<PaginationResponse<ProjectKeyResponse>>> getAll(
            @Valid @ModelAttribute ProjectKeyFilterRequest filter) {
        return noStore(HttpStatus.OK, "Projects retrieved", projects.getAll(filter));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ProjectKeyResponse>> getById(@PathVariable UUID id) {
        return noStore(HttpStatus.OK, "Project retrieved", projects.getById(id));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ProjectKeyResponse>> create(
            @Valid @RequestBody ProjectKeyRequest request) {
        return noStore(HttpStatus.CREATED, "Project created", projects.create(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ProjectKeyResponse>> update(
            @PathVariable UUID id, @Valid @RequestBody ProjectKeyUpdateRequest request) {
        return noStore(HttpStatus.OK, "Project updated", projects.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<ProjectKeyResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Project deleted", projects.delete(id));
    }

    @DeleteMapping("/{id}/images")
    public ApiResponse<DeletedAssetsResponse> deleteImages(@PathVariable UUID id) {
        return ApiResponse.success("Project images deleted", projects.deleteImages(id));
    }

    /** Responses can carry a project key, so they must never be cached. */
    private static <T> ResponseEntity<ApiResponse<T>> noStore(
            HttpStatus status, String message, T data) {
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(message, data));
    }
}

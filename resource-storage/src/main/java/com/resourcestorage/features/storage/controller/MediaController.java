package com.resourcestorage.features.storage.controller;

import com.resourcestorage.features.storage.dto.filter.AssetFilterRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadImagesRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.service.MediaService;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.shared.constant.StorageHeaders;
import com.resourcestorage.shared.dto.ApiResponse;
import com.resourcestorage.shared.dto.PaginationResponse;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Project-key protected API: upload, list and delete a project's images. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/media")
public class MediaController {

    private final MediaService media;
    private final ProjectKeyGuard projectKeys;

    @SecurityRequirement(name = "projectKey")
    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key,
            @Valid @ModelAttribute UploadImageRequest body) {
        return ApiResponse.success(
                "Image uploaded successfully", media.upload(projectKeys.authorize(key), body));
    }

    @SecurityRequirement(name = "projectKey")
    @PostMapping(
            value = "/upload-multiple",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<List<UploadResponse>> uploadMultiple(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key,
            @Valid @ModelAttribute UploadImagesRequest body) {
        return ApiResponse.success(
                "Images uploaded successfully", media.uploadAll(projectKeys.authorize(key), body));
    }

    @SecurityRequirement(name = "projectKey")
    @GetMapping
    public ApiResponse<PaginationResponse<AssetResponse>> getAll(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key,
            @Valid @ModelAttribute AssetFilterRequest filter) {
        return ApiResponse.success(
                "Images retrieved successfully",
                media.getAll(projectKeys.authorize(key), filter));
    }

    @SecurityRequirement(name = "projectKey")
    @GetMapping("/{id}")
    public ApiResponse<AssetResponse> getById(
            @PathVariable UUID id,
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key) {
        return ApiResponse.success(
                "Image retrieved successfully", media.getById(projectKeys.authorize(key), id));
    }

    @SecurityRequirement(name = "projectKey")
    @DeleteMapping("/{id}")
    public ApiResponse<AssetResponse> delete(
            @PathVariable UUID id,
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key) {
        return ApiResponse.success("Image deleted", media.delete(projectKeys.authorize(key), id));
    }

    @SecurityRequirement(name = "projectKey")
    @DeleteMapping
    public ApiResponse<DeletedAssetsResponse> deleteAll(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key) {
        return ApiResponse.success(
                "Images deleted", media.deleteAll(projectKeys.authorize(key)));
    }
}

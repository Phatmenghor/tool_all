package com.resourcestorage.features.storage.controller;

import com.resourcestorage.features.storage.component.ImageDelivery;
import com.resourcestorage.features.storage.dto.request.ImageQueryRequest;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadMultiRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.shared.constant.StorageHeaders;
import com.resourcestorage.shared.dto.ApiResponse;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import java.util.UUID;

/** Image API: key-protected upload and delete, plus public image files by URL. */
@RestController
@RequiredArgsConstructor
public class StorageController {

    private final StorageService media;
    private final ProjectKeyGuard projectKeys;
    private final ImageDelivery images;

    @SecurityRequirement(name = "projectKey")
    @PostMapping(value = "/api/v1/media/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key,
            @Valid @ModelAttribute UploadImageRequest body) {
        return ApiResponse.success(
                "Image uploaded successfully", media.upload(projectKeys.authorize(key), body));
    }

    @SecurityRequirement(name = "projectKey")
    @PostMapping(
            value = "/api/v1/media/upload/multi",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> uploadMulti(
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key,
            @Valid @ModelAttribute UploadMultiRequest body) {
        return ApiResponse.success(
                "Multi-size image uploaded successfully",
                media.uploadMulti(projectKeys.authorize(key), body));
    }

    @SecurityRequirement(name = "projectKey")
    @DeleteMapping("/api/v1/media/{id}")
    public ApiResponse<AssetResponse> delete(
            @PathVariable UUID id,
            @RequestHeader(value = StorageHeaders.PROJECT_KEY, required = false) String key) {
        return ApiResponse.success("Image deleted", media.delete(projectKeys.authorize(key), id));
    }

    /** Public, cached image file (no key needed). */
    @GetMapping("/media/{project}/{month}/{id}")
    public ResponseEntity<Resource> getImage(
            @PathVariable String project,
            @PathVariable String month,
            @PathVariable UUID id,
            @Valid @ModelAttribute ImageQueryRequest query,
            WebRequest request) {
        String path = "/media/" + project + "/" + month + "/" + id;

        return images.deliver(new ImageReadRequest(path, query.requestedSize()), request);
    }
}

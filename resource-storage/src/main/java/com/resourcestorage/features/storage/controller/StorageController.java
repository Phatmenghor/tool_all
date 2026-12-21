package com.resourcestorage.features.storage.controller;

import com.resourcestorage.features.storage.component.ImageDelivery;
import com.resourcestorage.features.storage.dto.request.ImageQueryRequest;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadMultiRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.service.StorageService;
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
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import java.util.UUID;

/** Image API: key-protected upload and delete, plus public image files by URL. */
@RestController
@RequiredArgsConstructor
public class StorageController {

    static final String UPLOAD_PATH = "/api/v1/media/upload";
    static final String MULTI_UPLOAD_PATH = UPLOAD_PATH + "/multi";
    static final String DELETE_PATH = "/api/v1/media/{id}";

    private final StorageService media;
    private final ImageDelivery images;

    @SecurityRequirement(name = "projectKey")
    @PostMapping(value = UPLOAD_PATH, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(
            @RequestAttribute(ProjectKeyFilter.PROJECT_CODE_ATTRIBUTE) String project,
            @Valid @ModelAttribute UploadImageRequest body) {
        return ApiResponse.success("Image uploaded successfully", media.upload(project, body));
    }

    @SecurityRequirement(name = "projectKey")
    @PostMapping(value = MULTI_UPLOAD_PATH, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> uploadMulti(
            @RequestAttribute(ProjectKeyFilter.PROJECT_CODE_ATTRIBUTE) String project,
            @Valid @ModelAttribute UploadMultiRequest body) {
        return ApiResponse.success(
                "Multi-size image uploaded successfully", media.uploadMulti(project, body));
    }

    @SecurityRequirement(name = "projectKey")
    @DeleteMapping(DELETE_PATH)
    public ApiResponse<AssetResponse> delete(
            @PathVariable UUID id,
            @RequestAttribute(ProjectKeyFilter.PROJECT_CODE_ATTRIBUTE) String project) {
        return ApiResponse.success("Image deleted", media.delete(project, id));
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

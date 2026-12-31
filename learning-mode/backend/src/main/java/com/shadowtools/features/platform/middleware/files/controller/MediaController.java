package com.shadowtools.features.platform.middleware.files.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.platform.middleware.files.dto.request.MediaMultiUploadRequest;
import com.shadowtools.features.platform.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.platform.middleware.files.service.MediaService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Image gateway for signed-in users: the project key stays on the server and images live in
 * Resource Storage.
 */
@RestController
@RequestMapping(ApiPaths.FILES)
@RequiredArgsConstructor
public class MediaController {

    private final MediaService media;

    @PostMapping(value = "/upload/multi", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<MediaResponse>> uploadMulti(
            @Valid @ModelAttribute MediaMultiUploadRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Multi-size image uploaded successfully",
                                media.uploadMulti(body.getFile())));
    }

    @DeleteMapping(PathSegments.ID)
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        media.delete(id);
        return ApiResponse.success("Image deleted successfully");
    }
}

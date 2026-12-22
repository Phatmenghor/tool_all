package com.shadowtools.features.middleware.files.controller;

import com.shadowtools.features.middleware.files.dto.request.MediaMultiUploadRequest;
import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.middleware.files.dto.request.MediaUploadRequest;
import com.shadowtools.features.middleware.files.service.MediaService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Image upload for signed-in users; images live in Resource Storage and are read from its public
 * URL.
 */
@RestController
@RequestMapping("/api/v1/files")
@RequiredArgsConstructor
public class MediaController {
    private final MediaService media;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<MediaResponse>> upload(
            @Valid @ModelAttribute MediaUploadRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Image uploaded successfully", media.upload(body.getFile())));
    }

    @PostMapping(value = "/upload-multiple", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<List<MediaResponse>>> uploadMultiple(
            @Valid @ModelAttribute MediaMultiUploadRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Images uploaded successfully", media.uploadAll(body.getFiles())));
    }
}

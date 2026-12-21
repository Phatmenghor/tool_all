package com.shadowtools.features.files.controller;

import com.shadowtools.features.files.dto.FileDtos.FileResponse;
import com.shadowtools.features.files.dto.FileDtos.FileUploadRequest;
import com.shadowtools.features.files.dto.FileDtos.FilesUploadRequest;
import com.shadowtools.features.files.dto.FileDtos.ImageQuery;
import com.shadowtools.features.files.service.FileStorageService;
import com.shadowtools.shared.dto.ApiResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

/**
 * Image upload (single + multiple, signed-in users) and ONE public endpoint to read any image in any size.
 * Images are stored in PostgreSQL as base64 in thumb (160px), medium (640px) and large (1600px) sizes.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class FileController {


    private final FileStorageService storage;


    @PostMapping(value = "/files/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<FileResponse>> upload(@Valid @ModelAttribute FileUploadRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Image uploaded successfully", storage.upload(body.getFile())));
    }

    @PostMapping(value = "/files/upload-multiple", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<List<FileResponse>>> uploadMultiple(@Valid @ModelAttribute FilesUploadRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Images uploaded successfully", storage.uploadAll(body.getFiles())));
    }

    /** GET /api/v1/public/files/{id}?size=thumb|medium|large (default large). Immutable, so cached for a year. */
    @GetMapping("/public/files/{id}")
    public ResponseEntity<byte[]> get(@PathVariable UUID id, @Valid @ModelAttribute ImageQuery query) {
        FileStorageService.Image image = storage.read(id, FileStorageService.Size.parse(query.getSize()));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff")
                .body(image.data());
    }

}

package com.shadowtools.features.files.controller;

import com.shadowtools.features.files.models.StoredFile;
import com.shadowtools.features.files.service.FileStorageService;
import com.shadowtools.shared.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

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

    private static final String READ_PATH = "/api/v1/public/files/";

    private final FileStorageService storage;

    public record FileResponse(UUID id, String filename, String contentType, int width, int height, String url, String thumbUrl, String mediumUrl, String largeUrl) {}

    @PostMapping(value = "/files/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<FileResponse>> upload(@RequestPart("file") MultipartFile file) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Image uploaded successfully", toResponse(storage.store(file))));
    }

    @PostMapping(value = "/files/upload-multiple", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<List<FileResponse>>> uploadMultiple(@RequestPart("files") List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Images uploaded successfully", storage.storeAll(files).stream().map(this::toResponse).toList()));
    }

    /** GET /api/v1/public/files/{id}?size=thumb|medium|large (default large). Immutable, so cached for a year. */
    @GetMapping("/public/files/{id}")
    public ResponseEntity<byte[]> get(@PathVariable UUID id, @RequestParam(required = false) String size) {
        FileStorageService.Image image = storage.read(id, FileStorageService.Size.parse(size));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
                .header("X-Content-Type-Options", "nosniff")
                .body(image.data());
    }

    private FileResponse toResponse(StoredFile f) {
        String url = READ_PATH + f.getId();
        return new FileResponse(f.getId(), f.getFilename(), f.getContentType(), f.getWidth(), f.getHeight(), url,
                url + "?size=thumb", url + "?size=medium", url + "?size=large");
    }
}

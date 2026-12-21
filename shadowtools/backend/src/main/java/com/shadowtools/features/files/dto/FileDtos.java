package com.shadowtools.features.files.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

public final class FileDtos {
    private FileDtos() {}

    // ── Requests ──

    @Data
    public static class FileUploadRequest {
        @NotNull(message = "file is required") private MultipartFile file;
    }

    @Data
    public static class FilesUploadRequest {
        @NotEmpty(message = "files are required") private List<MultipartFile> files; // count limit (10) is enforced by FileStorageService with TOO_MANY_FILES
    }

    // ── Filters (list / search / query) ──

    /** {@code ?size=thumb|medium|large} (default large). */
    @Data
    public static class ImageQuery {
        @Pattern(regexp = "^$|^(?i)(thumb|medium|large)$", message = "size must be thumb, medium or large") private String size;
    }

    // ── Responses ──

    public record FileResponse(UUID id, String filename, String contentType, int width, int height,
                               String url, String thumbUrl, String mediumUrl, String largeUrl) {}
}

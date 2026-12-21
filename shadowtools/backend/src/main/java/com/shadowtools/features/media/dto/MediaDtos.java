package com.shadowtools.features.media.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import lombok.Data;
import lombok.Value;
import org.springframework.web.multipart.MultipartFile;

/** Request and response types for image uploads. */
public final class MediaDtos {
    private MediaDtos() {}

    /** One image and its destination folder. */
    @Data
    public static class MediaUploadRequest {
        @NotNull(message = "file is required")
        private MultipartFile file;
    }

    /** Several images and their shared destination folder. */
    @Data
    public static class MediaMultiUploadRequest {
        /** The count limit is enforced by the service (TOO_MANY_FILES). */
        @NotEmpty(message = "files are required")
        private List<MultipartFile> files;
    }

    /**
     * Result of one upload. {@code path} is what is stored in the database; every {@code *Url} is
     * already a full public URL.
     */
    @Value
    public static class MediaResponse {
        String filename;
        String path;
        String url;
        String thumbUrl;
        String mediumUrl;
        String largeUrl;
    }
}

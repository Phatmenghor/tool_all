package com.shadowtools.features.middleware.files.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

/** One image and its destination folder. */
@Data
public class MediaUploadRequest {

    @NotNull(message = "file is required")
    private MultipartFile file;

    /** Optional size set: "SMALL" keeps only the small size. */
    @Pattern(regexp = "^(SMALL)?$", message = "variants must be SMALL")
    private String variants;
}

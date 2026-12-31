package com.shadowtools.features.platform.middleware.files.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

/** One image that Resource Storage keeps in all three sizes (sm, md, o). */
@Data
public class MediaMultiUploadRequest {
    @NotNull(message = "file is required")
    private MultipartFile file;
}

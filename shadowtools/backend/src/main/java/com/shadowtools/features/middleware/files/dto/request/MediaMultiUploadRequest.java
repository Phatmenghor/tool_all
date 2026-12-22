package com.shadowtools.features.middleware.files.dto.request;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

/** Several images and their shared destination folder. */
@Data
public class MediaMultiUploadRequest {

    /** The count limit is enforced by the service (TOO_MANY_FILES). */
    @NotEmpty(message = "files are required")
    private List<MultipartFile> files;
}

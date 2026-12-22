package com.shadowtools.features.jobs.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

/**
 * Multipart body of POST /public/jobs (and the admin preview): the tool, its JSON options and the
 * input files.
 */
@Data
public class JobSubmitRequest {

    @NotBlank(message = "tool is required")
    @Pattern(regexp = "^[a-z0-9-]+$")
    @Size(max = 100)
    private String tool;

    @Size(max = 2_100_000)
    private String options;

    private List<MultipartFile> files;

    @Size(max = 60)
    private String extraName;

    private MultipartFile extra;

    /** Normalizes an absent multipart file collection to an empty list. */
    public List<MultipartFile> filesOrEmpty() {
        return files == null ? List.of() : files;
    }
}

package com.shadowtools.features.jobs.dto.filter;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * {@code ?token=} that unlocks one job's status and download (download links are opened directly,
 * so it stays in the URL).
 */
@Data
public class JobTokenQuery {

    @NotBlank(message = "token is required")
    @Size(max = 128)
    private String token;
}

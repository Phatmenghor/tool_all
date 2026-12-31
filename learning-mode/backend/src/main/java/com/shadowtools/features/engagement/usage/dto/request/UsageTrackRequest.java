package com.shadowtools.features.engagement.usage.dto.request;

import com.shadowtools.enums.UsageSource;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** What the browser sends when someone opens a tool: which tool, and one id per opening. */
@Data
public class UsageTrackRequest {

    @NotBlank(message = "Tool is required")
    @Size(max = 100, message = "Tool is too long")
    private String toolSlug;

    /** Random id the page makes once per opening; a retry sends the same id. */
    @NotBlank(message = "Open id is required")
    @Pattern(regexp = "^[A-Za-z0-9-]{8,64}$", message = "Open id must be 8-64 letters, digits or -")
    private String openId;

    /** Optional hint of where the click came from; anything else is stored as DIRECT. */
    private UsageSource source;
}

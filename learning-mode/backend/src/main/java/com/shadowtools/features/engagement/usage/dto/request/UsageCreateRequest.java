package com.shadowtools.features.engagement.usage.dto.request;

import com.shadowtools.enums.UsageSource;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.UUID;

/** Staff adds a usage record by hand (back-fill, fixtures, demos). */
@Data
public class UsageCreateRequest {

    @NotBlank(message = "Tool is required")
    @Size(max = 100, message = "Tool is too long")
    private String toolSlug;

    /** Signed-in visitor; leave empty for a guest. */
    private UUID userId;

    /** Guest label, only used when there is no user. */
    @Size(max = 64, message = "Guest key is too long")
    private String guestKey;

    private UsageSource source;

    /** When the tool was opened; now when empty. */
    private LocalDateTime occurredAt;

    /** True keeps the record out of every public statistic. */
    private Boolean test;
}

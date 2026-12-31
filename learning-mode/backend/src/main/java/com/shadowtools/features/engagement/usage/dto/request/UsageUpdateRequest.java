package com.shadowtools.features.engagement.usage.dto.request;

import com.shadowtools.enums.UsageSource;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.UUID;

/** Changes one usage record; every field except the id is optional and left alone when empty. */
@Data
public class UsageUpdateRequest {

    @NotNull(message = "Id is required")
    private UUID id;

    @Size(max = 100, message = "Tool is too long")
    private String toolSlug;

    private UUID userId;

    /** True turns the record into a guest record. */
    private Boolean clearUser;

    @Size(max = 64, message = "Guest key is too long")
    private String guestKey;

    private UsageSource source;

    private LocalDateTime occurredAt;

    private Boolean test;
}

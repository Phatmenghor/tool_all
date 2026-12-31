package com.shadowtools.features.engagement.usage.dto.filter;

import com.shadowtools.enums.UsageSource;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Filters, search, sort and page of usage records. {@code search} looks at the tool slug and name
 * and the user's email and name. {@code sortBy}: occurredAt (default), toolSlug, source, test,
 * userEmail.
 */
@Data
@EqualsAndHashCode(callSuper = true)
public class ToolUsageFilterRequest extends BaseFilterRequest {

    @Size(max = 300, message = "Too many tools")
    private List<String> toolSlugs;

    private String categorySlug;

    /** REGISTERED (signed-in users only), GUEST (guests only) or empty for both. */
    @Pattern(regexp = "^(?i)(REGISTERED|GUEST)?$", message = "Actor must be REGISTERED or GUEST")
    private String actor;

    private UUID userId;

    private UsageSource source;

    /** True: only test rows. False: no test rows. Empty: both. */
    private Boolean test;

    /** Opened at or after this time. */
    private LocalDateTime from;

    /** Opened at or before this time. */
    private LocalDateTime to;
}

package com.shadowtools.features.testing.dto.request;

import com.shadowtools.enums.CheckStatus;
import com.shadowtools.enums.TestStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;

/**
 * A manual review. A null field keeps the stored value and an empty string clears it; checklist
 * entries are merged over the stored ones.
 */
public record ManualReviewRequest(
        @NotNull Long version,
        @NotNull TestStatus status,
        boolean draft,
        @Size(max = 60) Map<String, CheckStatus> checklist,
        @Pattern(regexp = "^$|FUNCTIONALITY|INCORRECT_OUTPUT|UI_UX|TRANSLATION|RESPONSIVE|PERFORMANCE|VALIDATION|SECURITY|OTHER",
                message = "Unknown issue type")
        String issueType,
        @Pattern(regexp = "^$|LOW|MEDIUM|HIGH|CRITICAL", message = "Unknown severity") String severity,
        @Size(max = 4000) String expected,
        @Size(max = 4000) String actual,
        @Size(max = 4000) String remarks,
        @Size(max = 4000) String suggestions,
        Boolean retestRequired,
        boolean confirmedPersonally) {}

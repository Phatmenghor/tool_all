package com.shadowtools.features.testing.dto.request;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** A bulk action on selected tools. There is deliberately no bulk approval. */
public record TestBulkRequest(
        @NotEmpty @Size(max = 500) List<@NotNull UUID> toolIds,
        @NotNull Action action,
        @Size(max = 500) String reason,
        @Pattern(regexp = "^$|LOW|MEDIUM|HIGH|CRITICAL", message = "Unknown priority") String priority) {

    public enum Action { ASSIGN_REVIEW, RETEST, RUN_AUTOMATED, SET_PRIORITY }
}

package com.shadowtools.features.feedback.dto;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.*;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class FeedbackDtos {
    private FeedbackDtos() {}

    // ── Requests ──

    /** Public form on a tool page. {@code website} is a hidden honeypot: people leave it empty, bots fill it. */
    @Data
    public static class FeedbackCreateRequest {
        @NotBlank @Size(max = 100) @Pattern(regexp = "^[a-z0-9-]+$", message = "Invalid tool") private String toolSlug;
        @Min(value = 1, message = "Rating is 1 to 5") @Max(value = 5, message = "Rating is 1 to 5") private Integer rating;
        @NotBlank(message = "Message is required") @Size(min = 5, max = 2000, message = "Message must be 5 to 2000 characters") private String message;
        @Size(max = 100, message = "Name is too long") private String contactName;
        @Email(message = "Enter a valid email") @Size(max = 255) private String contactEmail;
        @Size(max = 10) @Pattern(regexp = "^[a-zA-Z-]*$", message = "Invalid locale") private String locale;
        @Size(max = 200) private String website;
    }

    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class FeedbackFilterRequest extends BaseFilterRequest {
        private FeedbackStatus status;
        @Size(max = 100) @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid tool") private String toolSlug;
        /** true = read only, false = unread only, null = both. */
        private Boolean read;
        @Min(1) @Max(5) private Integer rating;
    }

    /** Staff review: new status and an optional internal note. */
    public record FeedbackUpdateRequest(
            @NotNull(message = "Status is required") FeedbackStatus status,
            @Size(max = 1000, message = "Note is too long") String adminNote
    ) {}


    // ── Responses ──

    /** What the public form gets back (no internal fields). */
    public record FeedbackReceipt(UUID id, LocalDateTime createdAt) {}

    public record FeedbackResponse(
            UUID id,
            String toolSlug,
            String toolName,
            Short rating,
            String message,
            String contactName,
            String contactEmail,
            UUID userId,
            String locale,
            FeedbackStatus status,
            Boolean isRead,
            LocalDateTime readAt,
            String adminNote,
            LocalDateTime resolvedAt,
            LocalDateTime createdAt,
            LocalDateTime updatedAt,
            String updatedBy
    ) {}

    /** One history step; fromStatus is null for "received". */
    public record FeedbackHistoryResponse(UUID id, FeedbackStatus fromStatus, FeedbackStatus toStatus, String note, String actor, LocalDateTime createdAt) {}

    public record DailyCount(String date, long count) {}

    public record ToolFeedbackCount(String toolSlug, String toolName, long count, Double avgRating) {}

    /** Everything the admin overview needs in one call. */
    public record FeedbackStatsResponse(
            long total,
            long unread,
            Map<String, Long> byStatus,
            Double avgRating,
            long ratingCount,
            Map<Integer, Long> ratingDistribution,
            List<DailyCount> daily30d,
            List<ToolFeedbackCount> topTools,
            List<FeedbackResponse> recent
    ) {}
}

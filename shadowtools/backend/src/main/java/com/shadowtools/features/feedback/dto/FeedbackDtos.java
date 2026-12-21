package com.shadowtools.features.feedback.dto;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.Value;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Request and response types for submitting and moderating tool feedback. */
public final class FeedbackDtos {
    public static final int MIN_RATING = 1;
    public static final int MAX_RATING = 5;
    private static final String RATING_RANGE_MESSAGE = "Rating is 1 to 5";

    private FeedbackDtos() {}

    // ── Requests ──

    /**
     * Public form on a tool page. {@code website} is a hidden honeypot: people leave it empty, bots
     * fill it.
     */
    @Data
    public static class FeedbackCreateRequest {
        @NotBlank
        @Size(max = 100)
        @Pattern(regexp = "^[a-z0-9-]+$", message = "Invalid tool")
        private String toolSlug;

        @Min(value = MIN_RATING, message = RATING_RANGE_MESSAGE)
        @Max(value = MAX_RATING, message = RATING_RANGE_MESSAGE)
        private Integer rating;

        @NotBlank(message = "Message is required")
        @Size(min = 5, max = 2000, message = "Message must be 5 to 2000 characters")
        private String message;

        @Size(max = 100, message = "Name is too long")
        private String contactName;

        @Email(message = "Enter a valid email")
        @Size(max = 255)
        private String contactEmail;

        @Size(max = 10)
        @Pattern(regexp = "^[a-zA-Z-]*$", message = "Invalid locale")
        private String locale;

        @Size(max = 200)
        private String website;
    }

    /** Filters and pagination for feedback moderation. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class FeedbackFilterRequest extends BaseFilterRequest {
        private FeedbackStatus status;

        @Size(max = 100)
        @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid tool")
        private String toolSlug;

        /** true = read only, false = unread only, null = both. */
        private Boolean read;

        @Min(1)
        @Max(5)
        private Integer rating;
    }

    /** Staff review: new status and an optional internal note. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FeedbackUpdateRequest {
        @NotNull(message = "Status is required")
        private FeedbackStatus status;

        @Size(max = 1000, message = "Note is too long")
        private String adminNote;
    }

    // ── Responses ──

    /** What the public form gets back (no internal fields). */
    @Value
    public static class FeedbackReceipt {
        UUID id;
        LocalDateTime createdAt;
    }

    /** Feedback details and moderation state. */
    @Value
    public static class FeedbackResponse {
        UUID id;
        String toolSlug;
        String toolName;
        Short rating;
        String message;
        String contactName;
        String contactEmail;
        UUID userId;
        String locale;
        FeedbackStatus status;
        Boolean isRead;
        LocalDateTime readAt;
        String adminNote;
        LocalDateTime resolvedAt;
        LocalDateTime createdAt;
        LocalDateTime updatedAt;
        String updatedBy;
    }

    /** One history step; fromStatus is null for "received". */
    @Value
    public static class FeedbackHistoryResponse {
        UUID id;
        FeedbackStatus fromStatus;
        FeedbackStatus toStatus;
        String note;
        String actor;
        LocalDateTime createdAt;
    }

    /** Feedback submission count for a reporting date. */
    @Value
    public static class DailyCount {
        String date;
        long count;
    }

    /** Feedback submission count for a tool. */
    @Value
    public static class ToolFeedbackCount {
        String toolSlug;
        String toolName;
        long count;
        Double avgRating;
    }

    /** Everything the admin overview needs in one call. */
    @Value
    public static class FeedbackStatsResponse {
        long total;
        long unread;
        Map<String, Long> byStatus;
        Double avgRating;
        long ratingCount;
        Map<Integer, Long> ratingDistribution;
        List<DailyCount> daily30d;
        List<ToolFeedbackCount> topTools;
        List<FeedbackResponse> recent;
    }
}

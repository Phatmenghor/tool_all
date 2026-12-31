package com.shadowtools.features.engagement.feedback.dto.response;

import com.shadowtools.enums.FeedbackStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** Feedback details and moderation state. */
@Value
public class FeedbackResponse {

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

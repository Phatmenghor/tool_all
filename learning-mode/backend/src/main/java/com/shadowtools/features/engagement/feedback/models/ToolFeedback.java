package com.shadowtools.features.engagement.feedback.models;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

/** A visitor's message about one tool, with its staff review state. */
@Entity
@Table(
        name = "tool_feedback",
        indexes = {
            @Index(name = "idx_feedback_status", columnList = "status"),
            @Index(name = "idx_feedback_tool", columnList = "tool_slug"),
            @Index(name = "idx_feedback_created", columnList = "created_at")
        })
@Getter
@Setter
@NoArgsConstructor
public class ToolFeedback extends BaseUUIDEntity {

    @Column(name = "tool_slug", nullable = false, length = 100)
    private String toolSlug;

    /** Tool name when the feedback was sent (kept even if the tool is renamed later). */
    @Column(name = "tool_name", nullable = false, length = 160)
    private String toolName;

    /** 1-5 stars, optional. */
    @Column(name = "rating")
    private Short rating;

    @Column(name = "message", nullable = false, length = 2000)
    private String message;

    @Column(name = "contact_name", length = 100)
    private String contactName;

    @Column(name = "contact_email", length = 255)
    private String contactEmail;

    /** Signed-in sender, if any. */
    @Column(name = "user_id", columnDefinition = "uuid")
    private UUID userId;

    @Column(name = "locale", length = 10)
    private String locale;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private FeedbackStatus status = FeedbackStatus.PENDING;

    @Column(name = "is_read", nullable = false)
    private Boolean isRead = false;

    @Column(name = "read_at")
    private LocalDateTime readAt;

    /** Internal staff note, never shown to the sender. */
    @Column(name = "admin_note", length = 1000)
    private String adminNote;

    /** When the status last became APPROVED, REJECTED or DONE. */
    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;
}

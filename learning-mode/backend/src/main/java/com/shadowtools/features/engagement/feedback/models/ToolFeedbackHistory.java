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

import java.util.UUID;

/**
 * One step in a feedback message's life: received (from = null) or a status change by staff, with
 * the note at that time.
 */
@Entity
@Table(
        name = "tool_feedback_history",
        indexes =
                @Index(
                        name = "idx_feedback_history_feedback",
                        columnList = "feedback_id, created_at"))
@Getter
@Setter
@NoArgsConstructor
public class ToolFeedbackHistory extends BaseUUIDEntity {

    @Column(name = "feedback_id", nullable = false, columnDefinition = "uuid")
    private UUID feedbackId;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 20)
    private FeedbackStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", nullable = false, length = 20)
    private FeedbackStatus toStatus;

    @Column(name = "note", length = 1000)
    private String note;

    /** Staff email, or "visitor" for the original submission. */
    @Column(name = "actor", nullable = false, length = 255)
    private String actor;
}

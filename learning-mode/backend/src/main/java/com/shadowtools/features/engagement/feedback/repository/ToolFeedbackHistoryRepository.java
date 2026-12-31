package com.shadowtools.features.engagement.feedback.repository;

import com.shadowtools.features.engagement.feedback.models.ToolFeedbackHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

/** Queries persisted feedback status changes. */
public interface ToolFeedbackHistoryRepository extends JpaRepository<ToolFeedbackHistory, UUID> {
    List<ToolFeedbackHistory> findByFeedbackIdAndIsDeletedFalseOrderByCreatedAtDesc(
            UUID feedbackId);
}

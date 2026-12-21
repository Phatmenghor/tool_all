package com.shadowtools.features.feedback.mapper;

import com.shadowtools.features.feedback.dto.FeedbackDtos.FeedbackHistoryResponse;
import com.shadowtools.features.feedback.dto.FeedbackDtos.FeedbackReceipt;
import com.shadowtools.features.feedback.dto.FeedbackDtos.FeedbackResponse;
import com.shadowtools.features.feedback.models.ToolFeedback;
import com.shadowtools.features.feedback.models.ToolFeedbackHistory;
import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;

/** Maps feedback and moderation records to API responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface FeedbackMapper {
    FeedbackResponse toResponse(ToolFeedback feedback);

    FeedbackReceipt toReceipt(ToolFeedback feedback);

    FeedbackHistoryResponse toHistory(ToolFeedbackHistory history);
}

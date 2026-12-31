package com.shadowtools.features.engagement.feedback.mapper;

import com.shadowtools.features.engagement.feedback.dto.request.FeedbackCreateRequest;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackHistoryResponse;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackReceipt;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackResponse;
import com.shadowtools.features.engagement.feedback.models.ToolFeedback;
import com.shadowtools.features.engagement.feedback.models.ToolFeedbackHistory;
import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.features.engagement.feedback.dto.request.FeedbackUpdateRequest;
import org.mapstruct.Mapper;
import org.mapstruct.MappingTarget;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

import java.util.UUID;

/** Maps feedback records and request DTOs using MapStruct. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface FeedbackMapper {

    FeedbackResponse toResponse(ToolFeedback feedback);

    FeedbackReceipt toReceipt(ToolFeedback feedback);

    FeedbackHistoryResponse toHistory(ToolFeedbackHistory history);

    /** Maps a public feedback submission into a new {@link ToolFeedback} entity. */
    @Mapping(target = "rating", expression = "java(r.getRating() == null ? null : r.getRating().shortValue())")
    @Mapping(target = "message", expression = "java(r.getMessage().strip())")
    @Mapping(target = "contactName", source = "contactName", qualifiedByName = "strippedOrNull")
    @Mapping(target = "contactEmail", source = "contactEmail", qualifiedByName = "strippedOrNull")
    @Mapping(target = "locale", source = "locale", qualifiedByName = "strippedOrNull")
    ToolFeedback toEntity(FeedbackCreateRequest r);

    /** Applies a staff review; a blank note arrives as null thanks to global trimming. */
    @Mapping(target = "id", ignore = true)
    void updateEntity(FeedbackUpdateRequest r, @MappingTarget ToolFeedback feedback);

    /** One review step in the feedback history. */
    @Mapping(target = "id", ignore = true)
    ToolFeedbackHistory toHistoryEntity(
            UUID feedbackId,
            FeedbackStatus fromStatus,
            FeedbackStatus toStatus,
            String note,
            String actor);

    @Named("strippedOrNull")
    default String strippedOrNull(String value) {
        if (value == null) return null;
        String stripped = value.strip();
        return stripped.isEmpty() ? null : stripped;
    }
}

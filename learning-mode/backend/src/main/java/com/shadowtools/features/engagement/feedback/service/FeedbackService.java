package com.shadowtools.features.engagement.feedback.service;

import com.shadowtools.features.engagement.feedback.dto.request.FeedbackCreateRequest;
import com.shadowtools.features.engagement.feedback.dto.filter.FeedbackFilterRequest;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackHistoryResponse;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackReceipt;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackResponse;
import com.shadowtools.features.engagement.feedback.dto.response.FeedbackStatsResponse;
import com.shadowtools.features.engagement.feedback.dto.request.FeedbackUpdateRequest;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.List;
import java.util.UUID;

/** Defines submission, moderation and reporting operations. */
public interface FeedbackService {
    /** Public: stores a visitor's feedback about a tool. */
    FeedbackReceipt submit(FeedbackCreateRequest request);

    PaginationResponse<FeedbackResponse> getAll(FeedbackFilterRequest filter);

    /** Opening a message marks it read. */
    FeedbackResponse getById(UUID id);

    /** Applies moderation changes and records transitions in feedback history. */
    FeedbackResponse update(UUID id, FeedbackUpdateRequest request);

    /** Status history, newest first (ends with "received"). */
    List<FeedbackHistoryResponse> history(UUID id);

    FeedbackResponse delete(UUID id);

    /** Aggregates moderation totals, ratings and recent submission activity. */
    FeedbackStatsResponse stats();

    /** Unread messages, for the admin sidebar badge. */
    long unreadCount();
}

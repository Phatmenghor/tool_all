package com.shadowtools.features.feedback.service;

import com.shadowtools.features.feedback.dto.FeedbackDtos.*;
import com.shadowtools.shared.dto.PaginationResponse;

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
    java.util.List<FeedbackHistoryResponse> history(UUID id);

    FeedbackResponse delete(UUID id);

    /** Aggregates moderation totals, ratings and recent submission activity. */
    FeedbackStatsResponse stats();

    /** Unread messages, for the admin sidebar badge. */
    long unreadCount();
}

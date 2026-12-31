package com.shadowtools.features.engagement.feedback.dto.response;

import com.shadowtools.enums.FeedbackStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** One history step; fromStatus is null for "received". */
@Value
public class FeedbackHistoryResponse {

    UUID id;
    FeedbackStatus fromStatus;
    FeedbackStatus toStatus;
    String note;
    String actor;
    LocalDateTime createdAt;
}

package com.shadowtools.features.feedback.dto.response;

import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** What the public form gets back (no internal fields). */
@Value
public class FeedbackReceipt {

    UUID id;
    LocalDateTime createdAt;
}

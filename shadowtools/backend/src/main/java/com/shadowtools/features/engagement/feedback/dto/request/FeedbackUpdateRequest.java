package com.shadowtools.features.engagement.feedback.dto.request;

import com.shadowtools.enums.FeedbackStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Staff review: new status and an optional internal note. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class FeedbackUpdateRequest {

    @NotNull(message = "Status is required")
    private FeedbackStatus status;

    @Size(max = 1000, message = "Note is too long")
    private String adminNote;
}

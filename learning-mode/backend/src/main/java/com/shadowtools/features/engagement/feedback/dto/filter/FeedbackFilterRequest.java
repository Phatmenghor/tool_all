package com.shadowtools.features.engagement.feedback.dto.filter;

import com.shadowtools.enums.FeedbackStatus;
import com.shadowtools.shared.constants.FeedbackConstants;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for feedback moderation. */
@EqualsAndHashCode(callSuper = true)
@Data
public class FeedbackFilterRequest extends BaseFilterRequest {

    private FeedbackStatus status;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid tool")
    private String toolSlug;

    /** true = read only, false = unread only, null = both. */
    private Boolean read;

    @Min(FeedbackConstants.MIN_RATING)
    @Max(FeedbackConstants.MAX_RATING)
    private Integer rating;
}

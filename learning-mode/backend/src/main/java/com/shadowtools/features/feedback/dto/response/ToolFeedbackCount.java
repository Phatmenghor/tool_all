package com.shadowtools.features.feedback.dto.response;

import lombok.Value;

/** Feedback submission count for a tool. */
@Value
public class ToolFeedbackCount {

    String toolSlug;
    String toolName;
    long count;
    Double avgRating;
}

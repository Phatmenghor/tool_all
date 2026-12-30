package com.shadowtools.features.masterdata.dto.response;

import lombok.Value;

/** Feedback summary shown on the dashboard. */
@Value
public class FeedbackSummary {

    long total;
    long unread;
    long pending;
    Double avgRating;
}

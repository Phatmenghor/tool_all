package com.shadowtools.features.feedback.dto.response;

import lombok.Value;

/** Feedback submission count for a reporting date. */
@Value
public class DailyCount {

    String date;
    long count;
}

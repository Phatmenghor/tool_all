package com.shadowtools.shared.dto;

import lombok.Value;

/** One day with a single count (sign-ups, feedback). */
@Value
public class DateCount {

    String date;
    long count;
}

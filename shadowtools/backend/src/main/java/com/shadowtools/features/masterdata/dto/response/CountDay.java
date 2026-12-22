package com.shadowtools.features.masterdata.dto.response;

import lombok.Value;

/** One day with a single count (sign-ups, feedback). */
@Value
public class CountDay {

    String date;
    long count;
}

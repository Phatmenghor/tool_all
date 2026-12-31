package com.shadowtools.features.engagement.usage.dto.response;

import lombok.Value;

import java.time.LocalDate;

/** Views on one day. */
@Value
public class DailyUsage {

    LocalDate date;
    long registered;
    long guest;
    long total;
}

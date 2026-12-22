package com.shadowtools.free.features.management.dto.response;

import lombok.Builder;
import lombok.Value;

/** The policy plus platform-wide totals. */
@Value
@Builder
public class SettingsResponse {
    PolicyResponse policy;
    long keys;
    long requests;
    long uploads;
}

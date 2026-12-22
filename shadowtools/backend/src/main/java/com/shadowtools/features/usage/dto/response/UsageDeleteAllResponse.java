package com.shadowtools.features.usage.dto.response;

import lombok.Value;

/** How many records a bulk delete removed. */
@Value
public class UsageDeleteAllResponse {

    long deleted;
}

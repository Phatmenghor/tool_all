package com.shadowtools.features.engagement.usage.dto.response;

import lombok.Value;

/** Always a success for the browser; says whether a row was written. */
@Value
public class UsageTrackReceipt {

    boolean recorded;

    /** RECORDED, DUPLICATE, REPEAT, UNKNOWN_TOOL or RATE_LIMITED. */
    String reason;
}

package com.shadowtools.free.features.management.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

/** The platform limits and switches, with the field names the service bridge expects. */
@Data
public class PolicyResponse {
    private boolean maintenance;
    private boolean ecommerce;
    private boolean movie;

    @JsonProperty("max_records")
    private int maxRecords;

    @JsonProperty("max_days")
    private int maxDays;

    @JsonProperty("max_keys")
    private int maxKeys;

    @JsonProperty("guest_minute")
    private int guestMinute;

    @JsonProperty("guest_day")
    private int guestDay;

    @JsonProperty("key_minute")
    private int keyMinute;

    @JsonProperty("key_day")
    private int keyDay;

    @JsonProperty("video_minute")
    private int videoMinute;
}

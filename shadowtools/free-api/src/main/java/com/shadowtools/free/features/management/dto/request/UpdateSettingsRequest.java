package com.shadowtools.free.features.management.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Body of PUT /internal/settings: every setting, none left out. */
@Data
public class UpdateSettingsRequest {

    @NotNull(message = "maintenance is required")
    private Boolean maintenance;

    @NotNull(message = "ecommerce is required")
    private Boolean ecommerce;

    @NotNull(message = "movie is required")
    private Boolean movie;

    @NotNull(message = "max_records is required")
    @Min(value = 1, message = "max_records must be at least 1")
    @Max(value = 1_000_000, message = "max_records must be at most 1000000")
    @JsonProperty("max_records")
    private Integer maxRecords;

    @NotNull(message = "max_days is required")
    @Min(value = 1, message = "max_days must be at least 1")
    @Max(value = 90, message = "max_days must be at most 90")
    @JsonProperty("max_days")
    private Integer maxDays;

    @NotNull(message = "max_keys is required")
    @Min(value = 1, message = "max_keys must be at least 1")
    @Max(value = 1_000_000, message = "max_keys must be at most 1000000")
    @JsonProperty("max_keys")
    private Integer maxKeys;

    @NotNull(message = "guest_minute is required")
    @Min(value = 1, message = "guest_minute must be at least 1")
    @Max(value = 1_000_000, message = "guest_minute must be at most 1000000")
    @JsonProperty("guest_minute")
    private Integer guestMinute;

    @NotNull(message = "guest_day is required")
    @Min(value = 1, message = "guest_day must be at least 1")
    @Max(value = 1_000_000, message = "guest_day must be at most 1000000")
    @JsonProperty("guest_day")
    private Integer guestDay;

    @NotNull(message = "key_minute is required")
    @Min(value = 1, message = "key_minute must be at least 1")
    @Max(value = 1_000_000, message = "key_minute must be at most 1000000")
    @JsonProperty("key_minute")
    private Integer keyMinute;

    @NotNull(message = "key_day is required")
    @Min(value = 1, message = "key_day must be at least 1")
    @Max(value = 1_000_000, message = "key_day must be at most 1000000")
    @JsonProperty("key_day")
    private Integer keyDay;

    @NotNull(message = "video_minute is required")
    @Min(value = 1, message = "video_minute must be at least 1")
    @Max(value = 1_000_000, message = "video_minute must be at most 1000000")
    @JsonProperty("video_minute")
    private Integer videoMinute;
}

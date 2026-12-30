package com.shadowtools.free.features.media.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

/** Query of the random picture routes; sizes and counts are bounded. */
@Data
public class RandomMediaQuery {

    @Min(value = 32, message = "width must be at least 32")
    @Max(value = 1024, message = "width must be at most 1024")
    private Integer width;

    @Min(value = 32, message = "height must be at least 32")
    @Max(value = 1024, message = "height must be at most 1024")
    private Integer height;

    @Min(value = 1, message = "count must be at least 1")
    @Max(value = 20, message = "count must be at most 20")
    private int count = 1;

    /** The same seed always draws the same picture. */
    private Integer seed;
}

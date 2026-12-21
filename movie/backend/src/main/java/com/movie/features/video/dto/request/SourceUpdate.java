package com.movie.features.video.dto.request;

import static com.movie.shared.constant.VideoConstants.MAX_PRIORITY;
import static com.movie.shared.constant.VideoConstants.MAX_SOURCE_NAME;
import static com.movie.shared.constant.VideoConstants.MIN_PRIORITY;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class SourceUpdate {
    @Size(max = MAX_SOURCE_NAME)
    String display_name;

    @Min(MIN_PRIORITY)
    @Max(MAX_PRIORITY)
    Integer priority;

    Boolean enabled;
}

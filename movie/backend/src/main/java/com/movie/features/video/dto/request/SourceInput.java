package com.movie.features.video.dto.request;

import static com.movie.shared.constant.VideoConstants.MAX_PRIORITY;
import static com.movie.shared.constant.VideoConstants.MAX_SOURCE_NAME;
import static com.movie.shared.constant.VideoConstants.MAX_VIDEO_URL_LENGTH;
import static com.movie.shared.constant.VideoConstants.MIN_PRIORITY;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class SourceInput {
    @NotBlank
    @Size(max = 20)
    String provider;

    @NotBlank
    @Size(max = MAX_VIDEO_URL_LENGTH)
    String url;

    @Size(max = MAX_SOURCE_NAME)
    String display_name;

    @Min(MIN_PRIORITY)
    @Max(MAX_PRIORITY)
    Integer priority;

    Boolean enabled;
}

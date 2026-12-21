package com.movie.features.video.dto.request;

import static com.movie.shared.constant.VideoConstants.MAX_VIDEO_URL_LENGTH;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class Validate {
    @NotBlank
    @Size(max = 20)
    String provider;

    @NotBlank
    @Size(max = MAX_VIDEO_URL_LENGTH)
    String url;

    Boolean check;
}

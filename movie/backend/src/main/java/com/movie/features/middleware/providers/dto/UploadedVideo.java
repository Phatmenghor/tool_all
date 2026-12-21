package com.movie.features.middleware.providers.dto;

import lombok.Value;

@Value
public class UploadedVideo {
    String provider;
    String url;
}

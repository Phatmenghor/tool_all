package com.movie.features.middleware.providers.dto;

import lombok.Value;

@Value
public class UploadedVideo {
    String provider;
    String url;
    String embed_url;
    String external_video_id;
}

package com.movie.features.video.service;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.ValidationResponse;

/** Uploads videos to configured providers and resolves video links for preview. */
public interface VideoService {
    UploadedVideo upload(UploadRequest request);

    ValidationResponse preview(Validate request);
}

package com.movie.features.video.service;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.dto.request.SourceArtwork;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;

import java.util.List;

public interface VideoSourceService {
    UploadedVideo upload(long id, UploadRequest request);

    ValidationResponse validate(Validate request);

    List<SourceResponse> adminSources(long id);

    SourceResponse addSource(long id, SourceInput input);

    SourceResponse updateSource(long id, long sourceId, SourceUpdate input);

    SourceVerificationResponse verifySource(long id, long sourceId);

    SourceResponse updateArtwork(long id, long sourceId, SourceArtwork artwork);

    SourceResponse deleteSource(long id, long sourceId);
}

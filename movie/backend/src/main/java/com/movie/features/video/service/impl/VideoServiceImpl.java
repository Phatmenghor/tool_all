package com.movie.features.video.service.impl;

import static com.movie.shared.constant.VideoConstants.PEERTUBE;

import com.movie.features.middleware.providers.component.VideoUrls;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.SourceVideoUpload;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.service.VideoService;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.Set;

@Service
@RequiredArgsConstructor
public class VideoServiceImpl implements VideoService {
    private final SourceVideoUpload uploads;
    private final VideoProviderIntegration integration;
    private final ApprovedOrigins origins;
    private final VideoResponseAssembler responses;

    @Override
    public UploadedVideo upload(UploadRequest request) {
        return uploads.upload(request);
    }

    @Override
    public ValidationResponse preview(Validate request) {
        String provider = request.getProvider();
        Parsed parsed =
                VideoUrls.parse(
                        provider,
                        request.getUrl(),
                        PEERTUBE.equals(provider) ? origins.all() : Set.of());
        var check =
                Boolean.TRUE.equals(request.getCheck())
                        ? integration.verify(parsed)
                        : Verification.of(null, null);
        return responses.validation(parsed, check);
    }
}

package com.movie.features.video.service.impl;

import static com.movie.features.video.component.VideoPriority.checkPriority;
import static com.movie.shared.constant.VideoConstants.*;

import com.movie.exception.ApiException;
import com.movie.features.middleware.files.service.FileService;
import com.movie.features.middleware.providers.component.VideoUrls;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.dto.Verification;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.SourceVideoUpload;
import com.movie.features.video.dto.request.SourceArtwork;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.mapper.VideoMapper;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.models.VideoSource;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.repository.VideoSourceRepository;
import com.movie.features.video.service.VideoSourceService;
import com.movie.shared.constant.HttpErrorCode;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class VideoSourceServiceImpl implements VideoSourceService {
    private final VideoRepository repository;
    private final VideoSourceRepository sources;
    private final VideoMapper mapper;
    private final VideoResponseAssembler responses;
    private final VideoProviderIntegration integration;
    private final ApprovedOrigins origins;
    private final FileService files;
    private final SourceVideoUpload uploads;

    @Override
    public UploadedVideo upload(long id, UploadRequest request) {
        return uploads.upload(id, request);
    }

    @Override
    public ValidationResponse validate(Validate request) {
        Parsed parsed = parse(request.getProvider(), request.getUrl());
        var check =
                Boolean.TRUE.equals(request.getCheck())
                        ? integration.verify(parsed)
                        : Verification.of(null, null);
        return responses.validation(parsed, check);
    }

    @Override
    public List<SourceResponse> adminSources(long id) {
        repository.requireMovie(id);
        return sources.findForMovie(id).stream().map(responses::source).toList();
    }

    @Transactional
    @Override
    public SourceResponse addSource(long id, SourceInput input) {
        var movie = repository.movie(id);
        Parsed parsed = parse(input.getProvider(), input.getUrl());
        var provider = repository.findProvider(parsed.getProvider());
        if (sources.existsByMovieMovieIdAndEmbedUrl(id, parsed.getEmbedUrl())) {
            throw ApiException.conflict("This video source is already added to the movie");
        }

        // Priority and name default to the provider's own.
        int priority = input.getPriority() == null ? provider.getPriority() : input.getPriority();
        checkPriority(priority, HttpErrorCode.INVALID_VIDEO_SOURCE.name());
        String name =
                input.getDisplay_name() == null || input.getDisplay_name().isBlank()
                        ? provider.getDisplayName()
                        : input.getDisplay_name();
        if (name.length() > MAX_SOURCE_NAME) {
            throw ApiException.badRequest(
                    HttpErrorCode.INVALID_VIDEO_SOURCE.name(), "Display name is too long");
        }

        var source = mapper.createSource(movie, provider, parsed, input, name, priority);
        return responses.source(sources.saveAndFlush(source));
    }

    @Transactional
    @Override
    public SourceResponse updateSource(long id, long sourceId, SourceUpdate input) {
        var source = lockSource(id, sourceId);
        if (input.getPriority() != null)
            checkPriority(input.getPriority(), HttpErrorCode.INVALID_VIDEO_SOURCE.name());
        String name = input.getDisplay_name();
        if (name != null && (name.isEmpty() || name.length() > MAX_SOURCE_NAME)) {
            throw ApiException.badRequest(
                    HttpErrorCode.INVALID_VIDEO_SOURCE.name(),
                    "Display name must be 1 to %d characters".formatted(MAX_SOURCE_NAME));
        }
        mapper.updateSource(input, source);
        return responses.source(source);
    }

    @Override
    public SourceVerificationResponse verifySource(long id, long sourceId) {
        var source = findSource(id, sourceId);
        Parsed parsed = parse(source.getProvider().getProviderCode(), source.getSourceUrl());
        var check = integration.verify(parsed);
        var status =
                check.getVerified() == null
                        ? null
                        : check.getVerified()
                                ? VideoSource.Status.ACTIVE
                                : VideoSource.Status.BROKEN;
        sources.saveVerification(source.getId(), status, check.getDurationSeconds(), Instant.now());
        return responses.verification(findSource(id, sourceId), check);
    }

    @Transactional
    @Override
    public SourceResponse updateArtwork(long id, long sourceId, SourceArtwork artwork) {
        var source = lockSource(id, sourceId);
        String image = files.asset(artwork.getImage_url());
        files.deleteReplacedPath(source.getImageUrl(), image);
        source.setImageUrl(image);
        return responses.source(source);
    }

    @Transactional
    @Override
    public SourceResponse deleteSource(long id, long sourceId) {
        var source = lockSource(id, sourceId);
        var response = responses.source(source);
        files.deleteReplacedPath(source.getImageUrl(), null);
        sources.delete(source);
        return response;
    }

    private VideoSource findSource(long movieId, long sourceId) {
        return sources.findForMovie(movieId, sourceId).orElseThrow(VideoSourceServiceImpl::missing);
    }

    private VideoSource lockSource(long movieId, long sourceId) {
        return sources.lockForMovie(movieId, sourceId).orElseThrow(VideoSourceServiceImpl::missing);
    }

    private static ApiException missing() {
        return ApiException.notFound(HttpErrorCode.MOVIE_NOT_FOUND.name(), "Record not found");
    }

    private Parsed parse(String provider, String url) {
        return VideoUrls.parse(provider, url, PEERTUBE.equals(provider) ? origins.all() : Set.of());
    }
}

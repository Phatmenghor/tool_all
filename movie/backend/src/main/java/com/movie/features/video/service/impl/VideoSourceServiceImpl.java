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
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.VideoSourceService;
import com.movie.shared.constant.HttpErrorCode;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class VideoSourceServiceImpl implements VideoSourceService {
    private final VideoRepository repository;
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
        return repository.movieSources(id).stream().map(responses::source).toList();
    }

    @Transactional
    @Override
    public SourceResponse addSource(long id, SourceInput input) {
        repository.requireMovie(id);
        Parsed parsed = parse(input.getProvider(), input.getUrl());
        var provider = repository.findProvider(parsed.getProvider());
        if (repository.sourceExists(id, parsed.getEmbedUrl())) {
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

        return responses.source(
                repository.addSource(
                        id,
                        provider.getProviderId(),
                        parsed,
                        name,
                        priority,
                        input.getEnabled() == null || input.getEnabled()));
    }

    @Transactional
    @Override
    public SourceResponse updateSource(long id, long sourceId, SourceUpdate input) {
        repository.source(id, sourceId);
        if (input.getPriority() != null)
            checkPriority(input.getPriority(), HttpErrorCode.INVALID_VIDEO_SOURCE.name());
        String name = input.getDisplay_name();
        if (name != null && (name.isEmpty() || name.length() > MAX_SOURCE_NAME)) {
            throw ApiException.badRequest(
                    HttpErrorCode.INVALID_VIDEO_SOURCE.name(),
                    "Display name must be 1 to %d characters".formatted(MAX_SOURCE_NAME));
        }
        return responses.source(repository.updateSource(sourceId, input));
    }

    @Override
    public SourceVerificationResponse verifySource(long id, long sourceId) {
        var source = repository.source(id, sourceId);
        Parsed parsed = parse((String) source.get("provider"), (String) source.get("source_url"));
        var check = integration.verify(parsed);
        var updated =
                repository.saveVerification(
                        sourceId, check.getVerified(), check.getDurationSeconds());
        return responses.verification(updated, check);
    }

    @Transactional
    @Override
    public SourceResponse updateArtwork(long id, long sourceId, SourceArtwork artwork) {
        var source = repository.lockMovieSource(id, sourceId);
        String image = files.asset(artwork.getImage_url());
        files.deleteReplacedPath((String) source.get("image_url"), image);
        return responses.source(repository.updateArtwork(sourceId, image));
    }

    @Transactional
    @Override
    public SourceResponse deleteSource(long id, long sourceId) {
        var removed = repository.deleteSource(id, sourceId);
        String image = (String) removed.get("image_url");
        if (image != null) files.deleteReplacedPath(image, null);
        return responses.source(removed);
    }

    private Parsed parse(String provider, String url) {
        return VideoUrls.parse(provider, url, PEERTUBE.equals(provider) ? origins.all() : Set.of());
    }
}

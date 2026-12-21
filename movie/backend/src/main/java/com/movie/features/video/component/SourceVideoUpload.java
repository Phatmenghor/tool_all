package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.VIDEO_EXTENSIONS;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.repository.VideoRepository;

import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.util.concurrent.Semaphore;

/** Validates and forwards uploads to configured video providers. */
@Component
public class SourceVideoUpload {
    private final VideoRepository repository;
    private final long maxBytes;
    private final VideoProviderIntegration integration;
    private final Semaphore slots;
    private final int maxTitleLength;

    public SourceVideoUpload(
            VideoRepository repository,
            MultipartProperties multipart,
            VideoIntegrationProperties properties,
            VideoProviderIntegration integration) {
        this.repository = repository;
        this.integration = integration;
        this.slots = new Semaphore(properties.getUpload().getConcurrentUploads());
        this.maxTitleLength = properties.getUpload().getMaxTitleLength();
        long configuredMaxBytes = properties.getUpload().getMaxBytes();
        this.maxBytes =
                configuredMaxBytes < 0 ? multipart.getMaxFileSize().toBytes() : configuredMaxBytes;
    }

    public UploadedVideo upload(long movieId, UploadRequest request) {
        String provider = request.getProvider();
        String title = request.getTitle();
        MultipartFile file = request.getFile();
        if (!integration.uploadConfigured(provider) || !repository.uploadEnabled(provider)) {
            throw ApiException.conflict("Upload is unavailable for this provider");
        }
        if (!repository.movieExists(movieId)) throw ApiException.notFound("Movie not found");
        if (title.isBlank()
                || title.length() > maxTitleLength
                || file.isEmpty()
                || (maxBytes >= 0 && file.getSize() > maxBytes)
                || !VIDEO_EXTENSIONS.containsKey(
                        file.getContentType() == null ? "" : file.getContentType())) {
            throw ApiException.badRequest("Check the title, video format and upload size");
        }
        if (!slots.tryAcquire()) throw ApiException.unavailable(null);
        try {
            return integration.upload(
                    provider, title, request.isPublicAccess(), request.isForKids(), file);
        } finally {
            slots.release();
        }
    }
}

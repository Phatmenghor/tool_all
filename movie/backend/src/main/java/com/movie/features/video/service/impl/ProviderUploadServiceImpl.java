package com.movie.features.video.service.impl;

import static com.movie.shared.component.VideoProviderHttp.remoteFailure;
import static com.movie.shared.constant.VideoConstants.VIDEO_EXTENSIONS;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.video.component.ProviderUploadClient;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.response.UploadedVideo;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.ProviderUploadService;

import lombok.extern.slf4j.Slf4j;

import org.springframework.boot.autoconfigure.web.servlet.MultipartProperties;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.concurrent.Semaphore;

/** Validates and forwards uploads to configured video providers. */
@Slf4j
@Service
public class ProviderUploadServiceImpl implements ProviderUploadService {
    private final VideoRepository repository;
    private final long maxBytes;
    private final ProviderUploadClient client;
    private final Semaphore slots;
    private final int maxTitleLength;

    public ProviderUploadServiceImpl(
            VideoRepository repository,
            MultipartProperties multipart,
            VideoIntegrationProperties properties,
            ProviderUploadClient client) {
        this.repository = repository;
        this.client = client;
        this.slots = new Semaphore(properties.getUpload().getConcurrentUploads());
        this.maxTitleLength = properties.getUpload().getMaxTitleLength();
        long configuredMaxBytes = properties.getUpload().getMaxBytes();
        this.maxBytes =
                configuredMaxBytes < 0 ? multipart.getMaxFileSize().toBytes() : configuredMaxBytes;
    }

    @Override
    public boolean configured(String provider) {
        return client.configured(provider);
    }

    @Override
    public UploadedVideo upload(long movieId, UploadRequest request) {
        String provider = request.getProvider();
        String title = request.getTitle();
        MultipartFile file = request.getFile();
        if (!configured(provider) || !repository.uploadEnabled(provider)) {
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
            return client.upload(request);
        } catch (IOException | UncheckedIOException exception) {
            log.warn("Provider upload failed: {}", exception.getClass().getSimpleName());
            throw remoteFailure();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw remoteFailure();
        } finally {
            slots.release();
        }
    }
}

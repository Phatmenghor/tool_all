package com.movie.features.middleware.media.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.model.MediaAsset;
import com.movie.features.middleware.media.repository.MediaAssetRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Deletes queued images only after their final reference has been removed. */
@Slf4j
@Component
@RequiredArgsConstructor
public class MediaCleanupWorker {
    private final MediaAssetRepository assets;
    private final MediaStorageClient storage;

    @Scheduled(fixedDelayString = "${app.media.cleanup-interval-ms}")
    @Transactional
    public void process() {
        assets.findPendingForUpdate().ifPresent(this::deleteIfUnused);
    }

    private void deleteIfUnused(MediaAsset asset) {
        if (assets.hasReference(asset.getId())) {
            asset.retain();
            return;
        }

        try {
            storage.delete(asset.getId());
            asset.markDeleted(Instant.now());
        } catch (ApiException error) {
            if (error.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                asset.markDeleted(Instant.now());
            } else {
                asset.recordCleanupAttempt(Instant.now());
                log.warn("Image cleanup retry scheduled ({})", error.code());
            }
        }
    }
}

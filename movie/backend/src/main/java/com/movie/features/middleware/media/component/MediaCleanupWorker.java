package com.movie.features.middleware.media.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.repository.MediaCleanupRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Deletes replaced images after the transaction that released their references commits. */
@Slf4j
@Component
@RequiredArgsConstructor
public class MediaCleanupWorker {
    private final MediaCleanupRepository repository;
    private final MediaStorageClient storage;

    @Scheduled(fixedDelayString = "${app.media.cleanup-interval-ms}")
    @Transactional
    public void process() {
        repository.next().ifPresent(this::deleteIfUnused);
    }

    private void deleteIfUnused(UUID id) {
        // Recheck after locking so a second worker or an assignment can finish first.
        repository.lock(id);
        if (!repository.pending(id)) return;
        if (repository.referenced(id)) {
            repository.complete(id, false);
            return;
        }

        try {
            storage.delete(id);
            repository.complete(id, true);
        } catch (ApiException error) {
            if (error.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                repository.complete(id, true);
            } else {
                repository.attempted(id);
                log.warn("Image cleanup retry scheduled ({})", error.code());
            }
        }
    }
}

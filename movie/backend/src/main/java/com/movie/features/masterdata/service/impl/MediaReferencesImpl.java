package com.movie.features.masterdata.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.component.MediaStorageClient;
import com.movie.features.masterdata.service.MediaReferences;
import com.movie.shared.constant.MediaHttp;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class MediaReferencesImpl implements MediaReferences {
    /** {@code /media/<project>/<yyyy-MM>/<uuid>} as written by Resource Storage. */
    private static final Pattern IMAGE_PATH =
            Pattern.compile("/media/[A-Za-z0-9_-]+/\\d{4}-\\d{2}/[0-9a-fA-F-]{36}");

    private final MediaStorageClient storage;

    @Override
    public String asset(String path) {
        if (path == null || path.isBlank()) return null;
        String imagePath;
        try {
            imagePath = URI.create(path).getPath();
        } catch (IllegalArgumentException error) {
            throw invalidImage();
        }
        if (imagePath == null
                || !IMAGE_PATH.matcher(imagePath).matches()
                || id(imagePath) == null) {
            throw invalidImage();
        }
        return imagePath;
    }

    @Override
    public void deleteReplacedPath(String previous, String current) {
        if (previous == null || !previous.startsWith(MediaHttp.IMAGE_PREFIX)) return;
        if (previous.equals(current)) return;
        UUID id = id(previous);
        if (id == null) return;
        try {
            storage.delete(id);
        } catch (ApiException error) {
            // Clean-up is best effort: the record change must not fail because of an old image.
            log.warn("Could not delete the replaced image {}: {}", id, error.code());
        }
    }

    @Override
    public void deleteReplaced(
            Map<String, Object> previous, Map<String, Object> current, String... fields) {
        for (String field : fields) {
            if (previous.get(field) instanceof String old) {
                deleteReplacedPath(old, (String) current.get(field));
            }
        }
    }

    private static UUID id(String path) {
        try {
            return UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private static ResponseStatusException invalidImage() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image path is not valid");
    }
}

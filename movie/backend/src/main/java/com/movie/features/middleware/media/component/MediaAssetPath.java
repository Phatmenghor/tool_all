package com.movie.features.middleware.media.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.constant.MediaHttp;

import lombok.Value;

import java.net.URI;
import java.util.Optional;
import java.util.UUID;

/** Reads the asset id at the end of a Resource Storage path. */
public final class MediaAssetPath {
    private MediaAssetPath() {}

    /** A validated image reference and its storage id. */
    @Value
    public static class Reference {
        String path;
        UUID id;
    }

    public static Reference reference(String value) {
        try {
            String path = URI.create(value).getPath();
            if (path != null && MediaHttp.IMAGE_PATH.matcher(path).matches()) {
                return new Reference(path, assetId(path));
            }
        } catch (IllegalArgumentException invalid) {
            // Use the same client-facing message for malformed paths and malformed ids.
        }
        throw ApiException.badRequest("Image path is not valid");
    }

    public static Optional<UUID> savedAssetId(String path) {
        if (path == null || !path.startsWith(MediaHttp.IMAGE_PREFIX)) return Optional.empty();
        try {
            return Optional.of(assetId(path));
        } catch (IllegalArgumentException invalid) {
            return Optional.empty();
        }
    }

    public static UUID assetId(String path) {
        return UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
    }
}

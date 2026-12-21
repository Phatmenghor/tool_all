package com.movie.features.middleware.files.component;

import com.movie.exception.ApiException;
import com.movie.features.middleware.files.constant.FileHttp;

import lombok.Value;

import java.net.URI;
import java.util.Optional;
import java.util.UUID;

/** Reads the asset id at the end of a Resource Storage path. */
public final class FileAssetPath {
    private FileAssetPath() {}

    /** A validated image reference and its storage id. */
    @Value
    public static class Reference {
        String path;
        UUID id;
    }

    public static Reference reference(String value, String project) {
        try {
            String path = URI.create(value).getPath();
            if (path != null
                    && path.startsWith(FileHttp.IMAGE_PREFIX + project + "/")
                    && FileHttp.IMAGE_PATH.matcher(path).matches()) {
                return new Reference(path, assetId(path));
            }
        } catch (IllegalArgumentException invalid) {
            // Use the same client-facing message for malformed paths and malformed ids.
        }
        throw ApiException.badRequest("Image path is not valid");
    }

    public static Optional<UUID> savedAssetId(String path, String project) {
        if (path == null || !path.startsWith(FileHttp.IMAGE_PREFIX + project + "/"))
            return Optional.empty();
        try {
            return Optional.of(assetId(path));
        } catch (IllegalArgumentException invalid) {
            return Optional.empty();
        }
    }

    private static UUID assetId(String path) {
        return UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
    }
}

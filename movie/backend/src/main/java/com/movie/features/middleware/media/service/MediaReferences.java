package com.movie.features.middleware.media.service;

import java.util.Map;

/** Rules for image paths saved on catalog and profile records, and clean-up of replaced images. */
public interface MediaReferences {
    /**
     * Validates a stored image path (a relative path or a full URL) and returns the relative path.
     * A blank value returns {@code null}.
     */
    String asset(String path);

    /** Validates that the image belongs to the signed-in user or is their existing image. */
    String profileAsset(String path, long userId, String existing);

    /** Deletes {@code previous} in Resource Storage when it is replaced by another path. */
    void deleteReplacedPath(String previous, String current);

    /** Applies {@link #deleteReplacedPath} to each named field of two maps. */
    void deleteReplaced(
            Map<String, Object> previous, Map<String, Object> current, String... fields);
}

package com.movie.features.masterdata.service;

import java.util.Map;

/** Rules for image paths saved on catalog and profile records, and clean-up of replaced images. */
public interface MediaReferences {
    /**
     * Validates a stored image path (a relative path or a full URL) and returns the relative path.
     * A blank value returns {@code null}.
     */
    String asset(String path);

    /** Deletes {@code previous} in Resource Storage when it is replaced by another path. */
    void deleteReplacedPath(String previous, String current);

    /** Applies {@link #deleteReplacedPath} to each named field of two maps. */
    void deleteReplaced(
            Map<String, Object> previous, Map<String, Object> current, String... fields);
}

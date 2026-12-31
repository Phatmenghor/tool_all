package com.shadowtools.features.platform.middleware.files.component;

/**
 * Helpers for links returned by Resource Storage (kept apart from MediaUrls so MapStruct ignores
 * them).
 */
public final class MediaPaths {
    private MediaPaths() {}

    /** Drops a {@code ?size=...} style query from a link returned by the storage. */
    public static String stripQuery(String link) {
        int query = link.indexOf('?');
        return query < 0 ? link : link.substring(0, query);
    }
}

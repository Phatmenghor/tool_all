package com.shadowtools.features.middleware.files.component;

import java.util.Map;
import java.util.UUID;

/** Port to Resource Storage; the only place that knows its HTTP API. */
public interface MediaStorageClient {

    /**
     * Uploads one image in one size set ("SMALL" keeps only the small size; null = default).
     *
     * @return the relative link of the stored image
     */
    String upload(String filename, String contentType, byte[] content, String variants);

    /**
     * Uploads one image in every size.
     *
     * @return relative links keyed by size (sm, md, o)
     */
    Map<String, String> uploadMulti(String filename, String contentType, byte[] content);

    /** Deletes an image; an already missing image is not an error. */
    void delete(UUID id);
}

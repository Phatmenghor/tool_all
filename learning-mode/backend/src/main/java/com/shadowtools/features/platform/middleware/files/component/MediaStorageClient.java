package com.shadowtools.features.platform.middleware.files.component;

import java.util.Map;
import java.util.UUID;

/** Port to Resource Storage; the only place that knows its HTTP API. */
public interface MediaStorageClient {

    /**
     * Uploads one image in every size.
     *
     * @return relative links keyed by size (sm, md, o)
     */
    Map<String, String> uploadMulti(String filename, String contentType, byte[] content);

    /** Deletes an image; an already missing image is not an error. */
    void delete(UUID id);
}

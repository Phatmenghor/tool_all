package com.shadowtools.features.middleware.files.dto.response;

import lombok.Value;

/**
 * Result of one upload. {@code path} is what is stored in the database; every {@code *Url} is
 * already a full public URL.
 */
@Value
public class MediaResponse {

    String filename;
    String path;
    String url;
    String thumbUrl;
    String mediumUrl;
    String largeUrl;
}

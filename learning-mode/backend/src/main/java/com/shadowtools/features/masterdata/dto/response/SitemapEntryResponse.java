package com.shadowtools.features.masterdata.dto.response;

import lombok.Value;

/** Public tool path and its last modification date. */
@Value
public class SitemapEntryResponse {

    String path;
    String lastModified;
}

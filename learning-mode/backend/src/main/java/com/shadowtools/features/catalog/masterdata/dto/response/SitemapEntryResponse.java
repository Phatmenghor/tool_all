package com.shadowtools.features.catalog.masterdata.dto.response;

import lombok.Value;

/** Public tool path and its last modification date. */
@Value
public class SitemapEntryResponse {

    String path;
    String lastModified;
}

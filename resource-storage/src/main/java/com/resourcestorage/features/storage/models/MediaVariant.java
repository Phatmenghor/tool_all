package com.resourcestorage.features.storage.models;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** One stored size of an image. Saved inside MediaAsset.variants as JSON. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class MediaVariant {

    private long bytes;
    private String contentType;

    /** Disk location. Null when the image bytes are kept in the database (media_asset_data). */
    private String fileKey;
}

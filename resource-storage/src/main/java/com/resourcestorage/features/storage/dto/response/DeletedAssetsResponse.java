package com.resourcestorage.features.storage.dto.response;

import lombok.Value;

import java.util.List;

@Value
public class DeletedAssetsResponse {
    /** Number of images marked deleted. */
    int queued;

    List<AssetResponse> items;
}

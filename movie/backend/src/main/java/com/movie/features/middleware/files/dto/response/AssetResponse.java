package com.movie.features.middleware.files.dto.response;

import lombok.Value;

import java.time.Instant;
import java.util.UUID;

/** Image record returned by Resource Storage when an image is deleted. */
@Value
public class AssetResponse {
    UUID id;
    String path;
    String project;
    String filename;
    Instant createdAt;
    Instant modified;
    long bytes;
}

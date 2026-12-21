package com.resourcestorage.features.storage.dto.response;

import lombok.Value;

/**
 * Upload result: only the relative path, for example {@code /media/movie/2026-12/<id>}. Clients save
 * it and add {@code ?size=sm|md|o} to read a smaller or the original version.
 */
@Value
public class UploadResponse {
    String relativePath;
}

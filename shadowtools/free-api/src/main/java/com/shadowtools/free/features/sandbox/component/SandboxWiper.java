package com.shadowtools.free.features.sandbox.component;

import com.shadowtools.free.features.media.component.ResourceStorageClient;
import com.shadowtools.free.features.sandbox.repository.SandboxDataRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Removes everything a sandbox owns: its stored images and its database rows. */
@Component
@RequiredArgsConstructor
public class SandboxWiper {

    private final SandboxDataRepository data;
    private final ResourceStorageClient storage;

    public void wipe(long box) {
        // Delete the stored images first, then the rows that point at them
        data.uploadUrls(box).forEach(storage::deleteQuietly);
        data.deleteAll(box);
    }
}

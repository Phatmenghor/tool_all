package com.shadowtools.features.catalog.service;

import java.util.Set;

/**
 * Loads the build-time manifest of implemented client-side tool engines generated from {@code
 * shadowtools-frontend/src/tools/registry.ts}.
 */
public interface ClientManifestService {

    /** Returns implementation codes listed in the browser manifest. */
    Set<String> registeredCodes();

    /** Checks whether the browser manifest contains the implementation code. */
    boolean isAvailable(String engineCode);
}

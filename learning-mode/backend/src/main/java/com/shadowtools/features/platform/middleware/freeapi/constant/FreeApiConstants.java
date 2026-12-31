package com.shadowtools.features.platform.middleware.freeapi.constant;

import com.shadowtools.shared.constants.ApiPaths;

/** Paths and limits for the proxy to the internal free-api service. */
public final class FreeApiConstants {
    private FreeApiConstants() {}

    public static final String API_KEYS = ApiPaths.API_V1 + "/api-keys";
    public static final String API_KEYS_ALL = API_KEYS + "/**";
    public static final String ADMIN_SETTINGS_PATH = ApiPaths.ADMIN + "/free-api";
    public static final String INTERNAL_SETTINGS_PATH = "/internal/settings";

    /** The only API-key paths that are forwarded. */
    public static final String API_KEY_PATH_REGEX =
            API_KEYS + "(?:/all|/[0-9]+(?:/(?:regenerate|extend|enable|disable|revoke|reset|usage|statistics))?)?";

    public static final int MAX_REQUEST_BYTES = 64 * 1024;
    public static final int MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
}

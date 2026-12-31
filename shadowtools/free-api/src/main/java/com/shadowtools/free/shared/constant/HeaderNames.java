package com.shadowtools.free.shared.constant;

/** HTTP header names, header values and request attributes used across filters, clients and config. */
public final class HeaderNames {

    public static final String API_KEY = "X-API-Key";
    public static final String SERVICE_TOKEN = "X-Service-Token";
    public static final String ACCOUNT = "X-Account";
    public static final String PROJECT_KEY = "X-Project-Key";
    public static final String RATE_LIMIT_REMAINING = "X-RateLimit-Remaining";
    public static final String CONTENT_TYPE_OPTIONS = "X-Content-Type-Options";

    public static final String CACHE_CONTROL = "Cache-Control";
    public static final String NO_STORE = "no-store";
    public static final String NOSNIFF = "nosniff";

    public static final String BEARER_PREFIX = "Bearer ";

    private HeaderNames() {}
}

package com.shadowtools.shared.constants;

/** HTTP header names read or written by the backend. */
public final class HeaderNames {
    private HeaderNames() {}

    public static final String REQUEST_ID = "X-Request-ID";
    public static final String TRACE_ID = "X-Trace-ID";
    public static final String FORWARDED_FOR = "X-Forwarded-For";
    public static final String FORWARDED_PROTO = "X-Forwarded-Proto";
    public static final String SERVICE_TOKEN = "X-Service-Token";
    public static final String ACCOUNT = "X-Account";
    public static final String MANAGE_TOKEN = "X-Manage-Token";
    public static final String CONTENT_TYPE = "Content-Type";
    public static final String AUTHORIZATION = "Authorization";
    public static final String CONTENT_DISPOSITION = "Content-Disposition";

    /** Cache-Control value for responses that must never be stored. */
    public static final String NO_STORE = "no-store";
}

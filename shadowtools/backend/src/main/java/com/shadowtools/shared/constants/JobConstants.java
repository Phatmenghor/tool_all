package com.shadowtools.shared.constants;

/** Limits and error codes shared across processing jobs. */
public final class JobConstants {

    public static final int MAX_OPTIONS_LENGTH = 2_100_000;
    public static final long OUTPUT_LIMIT_MULTIPLIER = 4;

    public static final String TOOL_UNAVAILABLE = "TOOL_UNAVAILABLE";
    public static final String RESULT_EXPIRED = "RESULT_EXPIRED";
    public static final String IO_ERROR = "IO_ERROR";
    public static final String INTERNAL_ERROR = "INTERNAL_ERROR";

    private JobConstants() {}
}

package com.shadowtools.free.shared.constant;

/** Time spans shared by retention, expiry and rate-limit code. */
public final class TimeConstants {

    /** Milliseconds in one minute. */
    public static final long MINUTE = 60_000L;

    /** Milliseconds in one day. */
    public static final long DAY = 86_400_000L;

    /** Retention given to a key when none is asked for. */
    public static final int DEFAULT_RETENTION_DAYS = 7;

    /** Minutes an access token stays valid. */
    public static final int ACCESS_TOKEN_MINUTES = 15;

    private TimeConstants() {}
}

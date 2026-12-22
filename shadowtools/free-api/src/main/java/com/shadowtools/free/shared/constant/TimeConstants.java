package com.shadowtools.free.shared.constant;

/** Time spans shared by retention, expiry and rate-limit code. */
public final class TimeConstants {

    /** Milliseconds in one day. */
    public static final long DAY = 86_400_000L;

    /** Retention given to a key when none is asked for. */
    public static final int DEFAULT_RETENTION_DAYS = 7;

    private TimeConstants() {}
}

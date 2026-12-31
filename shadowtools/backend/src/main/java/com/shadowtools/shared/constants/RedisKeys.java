package com.shadowtools.shared.constants;

/** Redis key prefixes; the keys themselves are built by appending the identifying value. */
public final class RedisKeys {
    private RedisKeys() {}

    /** Namespace for every key and cache written by this application. */
    public static final String PREFIX = "shadowtools:";

    public static final String LOGIN_FAILS = PREFIX + "login:fails:";
    public static final String LOGIN_LOCK = PREFIX + "login:lock:";
    public static final String SHORT_LINK_CREATE = PREFIX + "shortlink:create:";
    public static final String SHORT_LINK_PASSWORD_FAIL = PREFIX + "shortlink:pwfail:";

    public static final String USAGE_OPEN = "usage:open:";
    public static final String USAGE_REPEAT = "usage:repeat:";
    public static final String USAGE_BUDGET = "usage:budget:";
}

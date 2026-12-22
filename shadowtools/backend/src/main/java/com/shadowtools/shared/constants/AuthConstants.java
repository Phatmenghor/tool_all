package com.shadowtools.shared.constants;

/** Shared authentication, JWT claim and OTP constants. */
public final class AuthConstants {

    public static final int MAX_GOOGLE_AVATAR_LENGTH = 1000;
    public static final int MAX_FULL_NAME_LENGTH = 120;
    public static final int PLACEHOLDER_PASSWORD_BYTES = 32;
    public static final int RESULT_TOKEN_BYTES = 32;
    public static final int OTP_CODE_DIGITS = 6;
    public static final int OTP_SALT_BYTES = 16;
    public static final long MIN_BLACKLIST_TTL_MS = 1_000L;

    public static final String AUTHORIZATION_HEADER = "Authorization";
    public static final String TOKEN_TYPE_BEARER = "Bearer";
    public static final String BEARER_PREFIX = "Bearer ";

    public static final String CLAIM_USER_ID = "userId";
    public static final String CLAIM_ROLE = "role";
    public static final String CLAIM_TYPE = "type";

    private AuthConstants() {}
}

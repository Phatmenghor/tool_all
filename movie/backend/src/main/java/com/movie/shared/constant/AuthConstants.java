package com.movie.shared.constant;

import java.util.regex.Pattern;

/** Credential and refresh-token formats shared by the auth flow. */
public final class AuthConstants {
    public static final int TOKEN_BYTES = 32;
    // URL-safe Base64 without padding uses six bits per character.
    private static final int TOKEN_LENGTH = (TOKEN_BYTES * Byte.SIZE + 5) / 6;
    public static final Pattern TOKEN_FORMAT =
            Pattern.compile("[A-Za-z0-9_-]{" + TOKEN_LENGTH + "}");
    public static final int MIN_PASSWORD_CODE_POINTS = 6;
    public static final int MAX_PASSWORD_BYTES = 72;
    public static final Pattern ROLE_CODE = Pattern.compile("[A-Za-z][A-Za-z0-9_]{1,49}");

    private AuthConstants() {}
}

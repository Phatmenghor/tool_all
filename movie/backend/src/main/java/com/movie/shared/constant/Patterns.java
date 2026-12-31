package com.movie.shared.constant;

import java.util.regex.Pattern;

/** Regular expressions for log masking and profile input. */
public final class Patterns {
    public static final Pattern SECRET_PAIR =
            Pattern.compile(
                    "(?i)(\"?[a-z_]*(?:password|passwd|secret|token|key|authorization|cookie|otp|session)[a-z_]*\"?"
                        + "\\s*[:=]\\s*)(\"[^\"]*\"|[^,;&}\\s]+)");
    public static final Pattern BEARER_TOKEN =
            Pattern.compile("(?i)(bearer\\s+)[A-Za-z0-9._~+/=-]+");
    public static final Pattern PHONE = Pattern.compile("[+0-9 ()-]{5,30}");

    private Patterns() {}
}

package com.movie.features.middleware.providers.dto;

import lombok.Value;

/** Outcome of a provider health probe. */
@Value
public class ProviderProbe {
    public static final String BLOCKED_ADDRESS = "blocked_address";
    public static final String NO_INSTANCE_CONFIGURED = "no_instance_configured";
    public static final String UNREACHABLE = "unreachable";

    boolean up;
    String code;

    public static ProviderProbe http(int status, boolean up) {
        return new ProviderProbe(up, "http_" + status);
    }
}

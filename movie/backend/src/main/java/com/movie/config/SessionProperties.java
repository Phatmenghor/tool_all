package com.movie.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Token signing and lifetimes ({@code jwt}); every value comes from the YAML profile. */
@Getter
@Setter
@Validated
@ConfigurationProperties("jwt")
public class SessionProperties {
    /** Access token lifetime in milliseconds. */
    @Min(1000)
    private long expiration;

    /** Refresh token and session lifetime in milliseconds. */
    @Min(1000)
    private long refreshTokenExpiration;

    /** HMAC signing secret, at least 32 characters. */
    @NotBlank
    @Size(min = 32)
    private String secret;

    @NotBlank private String issuer;

    /** Delay between expired-session clean-ups in milliseconds. */
    @Min(1000)
    private long pruneIntervalMs;
}

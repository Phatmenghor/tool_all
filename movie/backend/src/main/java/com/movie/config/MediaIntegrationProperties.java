package com.movie.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Resource Storage connection ({@code app.media}); every value comes from the YAML profile. */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.media")
public class MediaIntegrationProperties {
    @NotBlank private String middlewareUrl;
    @NotBlank private String key;

    @Min(1)
    private long cleanupIntervalMs;

    @Min(1)
    private int connectTimeoutMs;

    @Min(1)
    private int readTimeoutMs;
}

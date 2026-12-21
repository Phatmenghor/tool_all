package com.movie.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Resource Storage connection ({@code app.media}); every value comes from the YAML profile. */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.media")
public class FileStorageProperties {
    @NotBlank private String middlewareUrl;
    @NotBlank private String key;

    @NotBlank
    @Pattern(regexp = "[A-Za-z0-9_-]+")
    private String project;

    @Min(1)
    private long cleanupIntervalMs;

    @Min(1)
    private int connectTimeoutMs;

    @Min(1)
    private int readTimeoutMs;
}

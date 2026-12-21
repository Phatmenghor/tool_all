package com.shadowtools.free.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Resource Storage connection settings.
 *
 * @param middlewareUrl internal base URL used by this service
 * @param project project slug the key belongs to
 * @param key project key sent as {@code X-Project-Key}; never logged
 * @param publicUrl base URL browsers use to read stored files
 */
@ConfigurationProperties("app.media")
@Validated
public record MediaIntegrationProperties(
        @NotBlank String middlewareUrl,
        @NotBlank String project,
        @NotNull String key,
        @NotBlank String publicUrl,
        @NotNull Duration connectTimeout,
        @NotNull Duration readTimeout) {

    /** Whether a project key is configured. */
    public boolean configured() {
        return !key.isBlank();
    }

    @Override
    public String toString() {
        return "MediaIntegrationProperties[middlewareUrl="
                + middlewareUrl
                + ", project="
                + project
                + "]";
    }
}

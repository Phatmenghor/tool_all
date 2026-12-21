package com.shadowtools.free.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Resource Storage connection settings.
 *
 * @param middlewareUrl internal base URL used by this service
 * @param project project slug the key belongs to
 * @param key project key sent as {@code X-Project-Key}; never logged
 * @param publicUrl base URL browsers use to read stored files
 */
@ConfigurationProperties("app.media")
public record MediaIntegrationProperties(
        @DefaultValue("http://localhost:8390") String middlewareUrl,
        @DefaultValue("shadowtools") String project,
        @DefaultValue("") String key,
        @DefaultValue("http://localhost:8390") String publicUrl,
        @DefaultValue("2s") Duration connectTimeout,
        @DefaultValue("10s") Duration readTimeout) {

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

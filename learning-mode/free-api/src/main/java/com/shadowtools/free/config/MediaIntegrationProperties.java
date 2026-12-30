package com.shadowtools.free.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.beans.ConstructorProperties;
import java.time.Duration;
import lombok.AllArgsConstructor;
import lombok.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Resource Storage connection settings. */
@ConfigurationProperties("app.media")
@Validated
@Value
@AllArgsConstructor(
        onConstructor_ =
                @ConstructorProperties({
                    "middlewareUrl",
                    "project",
                    "key",
                    "publicUrl",
                    "connectTimeout",
                    "readTimeout"
                }))
public class MediaIntegrationProperties {
    /** Internal base URL used by this service. */
    @NotBlank String middlewareUrl;

    /** Project slug the key belongs to. */
    @NotBlank String project;

    /** Project key sent as {@code X-Project-Key}. */
    @NotNull String key;

    /** Base URL browsers use to read stored files. */
    @NotBlank String publicUrl;

    @NotNull Duration connectTimeout;
    @NotNull Duration readTimeout;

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

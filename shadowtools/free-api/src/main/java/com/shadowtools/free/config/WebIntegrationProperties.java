package com.shadowtools.free.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties("app.web")
@Validated
public record WebIntegrationProperties(@NotBlank String origin, @NotNull String bridge) {
    @Override
    public String toString() {
        return "WebIntegrationProperties[origin=" + origin + "]";
    }
}

package com.shadowtools.free.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Profile;
import org.springframework.validation.annotation.Validated;

/** Validates the effective credentials at their usual property paths in production. */
@Profile("prod")
@ConfigurationProperties
@Validated
public record ProductionSecrets(@Valid @NotNull App app, @Valid @NotNull Spring spring) {
    public record App(@Valid @NotNull Web web, @Valid @NotNull Media media) {}

    public record Spring(@Valid @NotNull Datasource datasource) {}

    public record Web(@NotBlank String bridge) {
        @Override
        public String toString() {
            return "Web[bridge=redacted]";
        }
    }

    public record Media(@NotBlank String key) {
        @Override
        public String toString() {
            return "Media[key=redacted]";
        }
    }

    public record Datasource(@NotBlank String password) {
        @Override
        public String toString() {
            return "Datasource[password=redacted]";
        }
    }
}

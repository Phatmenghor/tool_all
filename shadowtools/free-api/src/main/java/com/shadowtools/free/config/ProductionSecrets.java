package com.shadowtools.free.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.beans.ConstructorProperties;
import lombok.AllArgsConstructor;
import lombok.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Profile;
import org.springframework.validation.annotation.Validated;

/** Validates the effective credentials at their usual property paths in production. */
@Profile("prod")
@ConfigurationProperties
@Validated
@Value
@AllArgsConstructor(onConstructor_ = @ConstructorProperties({"app", "spring"}))
public class ProductionSecrets {
    @Valid @NotNull App app;
    @Valid @NotNull Spring spring;

    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"web", "media"}))
    public static class App {
        @Valid @NotNull Web web;
        @Valid @NotNull Media media;
    }

    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"datasource"}))
    public static class Spring {
        @Valid @NotNull Datasource datasource;
    }

    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"bridge"}))
    public static class Web {
        @NotBlank String bridge;

        @Override
        public String toString() {
            return "Web[bridge=redacted]";
        }
    }

    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"key"}))
    public static class Media {
        @NotBlank String key;

        @Override
        public String toString() {
            return "Media[key=redacted]";
        }
    }

    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"password"}))
    public static class Datasource {
        @NotBlank String password;

        @Override
        public String toString() {
            return "Datasource[password=redacted]";
        }
    }
}

package com.movie.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import lombok.Data;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.Map;

/** Request budgets and route mappings loaded from api-rate-limits.yml. */
@Data
@Validated
@ConfigurationProperties("app.rate-limits")
public class RateLimitProperties {
    @Valid @NotNull private Budget fallback;
    @Valid @NotNull private Budget loginAccount;
    @NotEmpty private Map<String, @NotNull @Valid Budget> routes;

    /** Number of requests permitted during a fixed Redis window. */
    @Data
    public static class Budget {
        @Positive private int requests;
        @Positive private int seconds;
    }
}

package com.shadowtools.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.Map;

@Getter
@Setter
@Validated
@ConfigurationProperties("app.rate-limits")
public class RateLimitProperties {
    private boolean enabled = true;
    @Valid @NotNull private Rule fallback;
    @NotEmpty private Map<String, @NotNull @Valid Rule> routes;

    @Getter
    @Setter
    public static class Rule {
        @Positive private int requests;
        @Positive private int seconds;
    }
}

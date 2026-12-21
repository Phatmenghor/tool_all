package com.movie.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** API log shaping ({@code app.logging}): body length and the placeholder for hidden values. */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.logging")
public class LoggingProperties {
    /** Longest logged request/response text before it is cut. */
    @Min(16)
    private int maxBodyLength;

    @NotBlank private String mask;
}

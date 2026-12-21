package com.movie.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

/** Sign-in throttling, password hashing and CORS ({@code app.security}). */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.security")
public class SecurityProperties {
    @NotEmpty private List<@NotBlank String> allowedOrigins;

    private boolean secureCookies;

    private List<String> trustedProxies;

    @Min(4)
    private int bcryptStrength;
}

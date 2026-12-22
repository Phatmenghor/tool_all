package com.movie.config;

import jakarta.validation.constraints.Min;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

/** Sign-in throttling, cookies and password hashing ({@code app.security}). */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.security")
public class SecurityProperties {
    private boolean secureCookies;

    private List<String> trustedProxies;

    @Min(4)
    private int bcryptStrength;
}

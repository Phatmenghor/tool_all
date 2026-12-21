package com.movie.config;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Administrator created on first start ({@code app.admin}). */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.admin")
public class AdminProperties {
    @NotBlank @Email private String email;
    @NotBlank private String password;
}

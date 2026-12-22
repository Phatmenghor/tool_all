package com.shadowtools.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;


/** Typed binding of the {@code app.*} configuration tree. */
@Getter
@Setter
@Validated
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    @Valid @NotNull private Init init;
    @Valid @NotNull private Media media;
    @Valid @NotNull private Site site;

    /** Configures the optional initial administrator account. */
    @Getter
    @Setter
    public static class Init {
        @NotNull private Boolean createAdmin;
        @NotBlank @Email private String adminEmail;
        @NotBlank private String adminPassword;
    }

    /**
     * Resource Storage (image middleware) connection; the key is sent as {@code X-Project-Key} and
     * never logged.
     */
    @Getter
    @Setter
    public static class Media {
        /** Internal base URL used by the backend for uploads and deletes. */
        @NotBlank private String middlewareUrl;

        /** Project slug that prefixes every stored path ({@code /media/<project>/...}). */
        @NotBlank private String project;

        @NotNull private String key;

        /**
         * Base URL browsers use to read images; prepended to stored relative paths in API
         * responses.
         */
        @NotBlank private String publicUrl;

        @NotNull
        @Min(1)
        private Integer connectTimeoutMs;

        @NotNull
        @Min(1)
        private Integer readTimeoutMs;

        @NotNull
        @Min(1)
        private Integer maxFileMb;
    }

    /** Configures the public frontend URL and anonymous visitor identifier salt. */
    @Getter
    @Setter
    public static class Site {
        @NotBlank private String publicUrl;

        /** Anonymous visitors are identified by a salted hash of their IP; this is the salt. */
        @NotBlank private String ipHashSalt;
    }
}

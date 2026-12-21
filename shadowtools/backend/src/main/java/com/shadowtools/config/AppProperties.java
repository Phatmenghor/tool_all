package com.shadowtools.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

/** Typed binding of the {@code app.*} configuration tree. */
@Getter
@Setter
@Validated
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    @Valid @NotNull private Init init;
    @Valid @NotNull private Worker worker;
    @Valid @NotNull private Storage storage;
    @Valid @NotNull private Media media;
    @Valid @NotNull private RateLimit rateLimit;
    @Valid @NotNull private Site site;
    @Valid @NotNull private Limits limits;
    @NotEmpty private List<@NotBlank String> corsAllowedOrigins;

    /** Configures the optional initial administrator account. */
    @Getter
    @Setter
    public static class Init {
        @NotNull private Boolean createAdmin;
        @NotBlank @Email private String adminEmail;
        @NotBlank private String adminPassword;
    }

    /** Configures connections to the processing worker and its health cache. */
    @Getter
    @Setter
    public static class Worker {
        /** Base URL of the Python worker (internal network only). */
        @NotBlank private String baseUrl;

        /**
         * Shared secret sent as X-Worker-Key. Required (>= 32 chars) - the app refuses to start
         * without it.
         */
        @NotBlank
        @Size(min = 32, message = "WORKER_API_KEY must be at least 32 characters")
        private String apiKey;

        @NotNull
        @Min(1)
        private Integer timeoutSeconds;

        @NotNull
        @Min(0)
        private Integer healthCacheSeconds;
    }

    /** Configures private job-result storage and retention. */
    @Getter
    @Setter
    public static class Storage {
        /**
         * Private directory for result files. Never served statically; downloads go through a token
         * check.
         */
        @NotBlank private String dir;

        @NotNull
        @Min(1)
        private Integer ttlMinutes;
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

        @NotNull
        @Min(1)
        private Integer maxFiles;
    }

    /** Configures request budgets by endpoint group. */
    @Getter
    @Setter
    public static class RateLimit {
        @NotNull private Boolean enabled;

        @NotNull
        @Min(1)
        private Integer requestsPerMinute;

        @NotNull
        @Min(1)
        private Integer authRequestsPerMinute;

        @NotNull
        @Min(1)
        private Integer jobsPerMinute;
    }

    /** Global technical limits for uploads (there are no plans: every visitor gets the same). */
    @Getter
    @Setter
    public static class Limits {
        @NotNull
        @Min(1)
        private Integer maxFileMb;

        @NotNull
        @Min(1)
        private Integer maxPages;

        @NotNull
        @Min(1)
        private Integer maxDpi;

        @NotNull private Boolean batchEnabled;

        /**
         * Ceiling for the combined size of all files in one multi-file job (each file is still
         * bound by maxFileMb).
         */
        @NotNull
        @Min(1)
        private Integer maxBatchMb;

        /** Ceiling for one multi-file job's total result (zip) size. */
        @NotNull
        @Min(1)
        private Integer maxBatchOutputMb;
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

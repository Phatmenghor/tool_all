package com.shadowtools.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/** Typed binding of the {@code app.*} configuration tree. */
@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private static final String DEFAULT_FRONTEND_URL = "http://localhost:3000";

    private Init init = new Init();
    private Worker worker = new Worker();
    private Storage storage = new Storage();
    private Media media = new Media();
    private RateLimit rateLimit = new RateLimit();
    private Site site = new Site();
    private Limits limits = new Limits();
    private List<String> corsAllowedOrigins = List.of(DEFAULT_FRONTEND_URL);

    /** Configures the optional initial administrator account. */
    @Data
    public static class Init {
        private boolean createAdmin = true;
        private String adminEmail = "admin@shadowtools.local";
        private String adminPassword = "ChangeMe123!";
    }

    /** Configures connections to the processing worker and its health cache. */
    @Data
    public static class Worker {
        /** Base URL of the Python worker (internal network only). */
        private String baseUrl = "http://localhost:8090";

        /**
         * Shared secret sent as X-Worker-Key. Required (>= 32 chars) - the app refuses to start
         * without it.
         */
        private String apiKey = "";

        private int timeoutSeconds = 150;
        private int healthCacheSeconds = 20;
    }

    /** Configures private job-result storage and retention. */
    @Data
    public static class Storage {
        /**
         * Private directory for result files. Never served statically; downloads go through a token
         * check.
         */
        private String dir = "./data/results";

        private int ttlMinutes = 30;
    }

    /**
     * Resource Storage (image middleware) connection; the key is sent as {@code X-Project-Key} and
     * never logged.
     */
    @Data
    public static class Media {
        /** Internal base URL used by the backend for uploads and deletes. */
        private String middlewareUrl = "http://localhost:8390";

        /** Project slug that prefixes every stored path ({@code /media/<project>/...}). */
        private String project = "shadowtools";

        private String key = "";

        /**
         * Base URL browsers use to read images; prepended to stored relative paths in API
         * responses.
         */
        private String publicUrl = "http://localhost:8390";

        private int connectTimeoutMs = 2000;
        private int readTimeoutMs = 10000;
        private int maxFileMb = 5;
        private int maxFiles = 10;
    }

    /** Configures request budgets by endpoint group. */
    @Data
    public static class RateLimit {
        private boolean enabled = true;
        private int requestsPerMinute = 240;
        private int authRequestsPerMinute = 20;
        private int jobsPerMinute = 20;
    }

    /** Global technical limits for uploads (there are no plans: every visitor gets the same). */
    @Data
    public static class Limits {
        private int maxFileMb = 100;
        private int maxPages = 200;
        private int maxDpi = 300;
        private boolean batchEnabled = true;

        /**
         * Ceiling for the combined size of all files in one multi-file job (each file is still
         * bound by maxFileMb).
         */
        private int maxBatchMb = 400;

        /** Ceiling for one multi-file job's total result (zip) size. */
        private int maxBatchOutputMb = 600;
    }

    /** Configures the public frontend URL and anonymous visitor identifier salt. */
    @Data
    public static class Site {
        private String publicUrl = DEFAULT_FRONTEND_URL;

        /** Anonymous visitors are identified by a salted hash of their IP; this is the salt. */
        private String ipHashSalt = "";
    }
}

package com.shadowtools.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/** Typed binding of the {@code app.*} configuration tree. */
@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Init init = new Init();
    private Worker worker = new Worker();
    private Storage storage = new Storage();
    private RateLimit rateLimit = new RateLimit();
    private Site site = new Site();
    private List<String> corsAllowedOrigins = List.of("http://localhost:3000");

    @Data
    public static class Init {
        private boolean createAdmin = true;
        private String adminEmail = "admin@shadowtools.local";
        private String adminPassword = "ChangeMe123!";
    }

    @Data
    public static class Worker {
        /** Base URL of the Python worker (internal network only). */
        private String baseUrl = "http://localhost:8090";
        /** Shared secret sent as X-Worker-Key. Required (>= 32 chars) - the app refuses to start without it. */
        private String apiKey = "";
        private int timeoutSeconds = 150;
        private int healthCacheSeconds = 20;
    }

    @Data
    public static class Storage {
        /** Private directory for result files. Never served statically; downloads go through a token check. */
        private String dir = "./data/results";
        private int ttlMinutes = 30;
    }

    @Data
    public static class RateLimit {
        private boolean enabled = true;
        private int requestsPerMinute = 240;
        private int authRequestsPerMinute = 20;
        private int jobsPerMinute = 20;
    }

    @Data
    public static class Site {
        private String publicUrl = "http://localhost:3000";
        /** Anonymous visitors are identified by a salted hash of their IP; this is the salt. */
        private String ipHashSalt = "";
    }
}

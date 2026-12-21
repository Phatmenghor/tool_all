package com.movie.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import lombok.Getter;
import lombok.Setter;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Video provider integration ({@code app.video}); every value comes from the YAML profile. */
@Getter
@Setter
@Validated
@ConfigurationProperties("app.video")
public class VideoIntegrationProperties {
    @Valid @NotNull private Dailymotion dailymotion;
    @Valid @NotNull private PeerTube peertube;
    @Valid @NotNull private Rumble rumble;
    @Valid @NotNull private Playback playback;
    @Valid @NotNull private Upload upload;
    @Valid @NotNull private Http http;
    @Valid @NotNull private Schedule schedule;

    /** Dailymotion account, player and endpoints. */
    @Getter
    @Setter
    public static class Dailymotion {
        @NotNull private String clientId;
        @NotNull private String clientSecret;
        @NotNull private String playerId;
        @NotNull private String profileId;
        @NotBlank private String apiUrl;
        @NotBlank private String oauthUrl;
        @NotBlank private String playerUrl;
    }

    /** PeerTube instance and upload credentials; empty means not configured. */
    @Getter
    @Setter
    public static class PeerTube {
        @NotNull private String instanceUrl;
        @NotNull private String allowedOrigins;
        @NotNull private String uploadToken;

        @Min(0)
        private int uploadChannel;
    }

    /** Rumble endpoint used by the provider test. */
    @Getter
    @Setter
    public static class Rumble {
        @NotBlank private String homeUrl;
    }

    /** Player behaviour sent to the public site, and playback-event limits. */
    @Getter
    @Setter
    public static class Playback {
        @Min(2000)
        @Max(120000)
        private int readinessTimeoutMs;

        @Min(0)
        @Max(5)
        private int maxRetries;

        @Min(1)
        private int eventRetentionDays;
    }

    /** Provider upload limits. */
    @Getter
    @Setter
    public static class Upload {
        /** Maximum video size in bytes; a negative value uses the multipart limit. */
        private long maxBytes;

        @Min(1)
        private int concurrentUploads;

        @Min(1)
        private int maxTitleLength;
    }

    /** Timeouts and limits for calls to provider hosts. */
    @Getter
    @Setter
    public static class Http {
        private String egressProxyHost;

        @Min(1)
        @jakarta.validation.constraints.Max(65535)
        private Integer egressProxyPort;

        @Min(1)
        private int healthConnectTimeoutMs;

        @Min(1)
        private int uploadConnectTimeoutMs;

        @Min(1)
        private int probeTimeoutMs;

        @Min(1)
        private int requestTimeoutMs;

        @Min(1)
        private int multipartTimeoutMinutes;

        @Min(1)
        private int responseLimitBytes;

        @NotBlank private String userAgent;
    }

    /** Background jobs. */
    @Getter
    @Setter
    public static class Schedule {
        @Min(1000)
        private long healthIntervalMs;

        @Min(0)
        private long healthInitialDelayMs;

        @NotBlank private String pruneCron;

        @Min(1)
        private int providerFailureThreshold;
    }
}

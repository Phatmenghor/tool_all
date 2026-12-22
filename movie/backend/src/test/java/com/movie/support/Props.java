package com.movie.support;

import com.movie.config.CatalogProperties;
import com.movie.config.FileStorageProperties;
import com.movie.config.LoggingProperties;
import com.movie.config.RateLimitProperties;
import com.movie.config.SecurityProperties;
import com.movie.config.SessionProperties;
import com.movie.config.VideoIntegrationProperties;

import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.UncheckedIOException;

/** Configuration objects for tests, filled with the same values as the local YAML profile. */
public final class Props {
    private Props() {}

    /** Dailymotion settings with the given account and player. */
    public static VideoIntegrationProperties.Dailymotion dailymotion(
            String clientId, String clientSecret, String playerId, String profileId) {
        var value = new VideoIntegrationProperties.Dailymotion();
        value.setClientId(clientId);
        value.setClientSecret(clientSecret);
        value.setPlayerId(playerId);
        value.setProfileId(profileId);
        value.setApiUrl("https://api.dailymotion.com");
        value.setOauthUrl("https://oauth2.dailymotion.com/v2/token");
        value.setPlayerUrl("https://geo.dailymotion.com/player");
        return value;
    }

    /** PeerTube settings. */
    public static VideoIntegrationProperties.PeerTube peertube(
            String instanceUrl, String allowedOrigins, String uploadToken, int uploadChannel) {
        var value = new VideoIntegrationProperties.PeerTube();
        value.setInstanceUrl(instanceUrl);
        value.setAllowedOrigins(allowedOrigins);
        value.setUploadToken(uploadToken);
        value.setUploadChannel(uploadChannel);
        return value;
    }

    /** Player settings. */
    public static VideoIntegrationProperties.Playback playback(
            int readinessTimeoutMs, int maxRetries) {
        var value = new VideoIntegrationProperties.Playback();
        value.setReadinessTimeoutMs(readinessTimeoutMs);
        value.setMaxRetries(maxRetries);
        value.setEventRetentionDays(30);
        return value;
    }

    /** Upload settings. */
    public static VideoIntegrationProperties.Upload upload(long maxBytes) {
        var value = new VideoIntegrationProperties.Upload();
        value.setMaxBytes(maxBytes);
        value.setConcurrentUploads(2);
        value.setMaxTitleLength(120);
        return value;
    }

    /** Whole video configuration from the four variable parts. */
    public static VideoIntegrationProperties video(
            VideoIntegrationProperties.Dailymotion dailymotion,
            VideoIntegrationProperties.PeerTube peertube,
            VideoIntegrationProperties.Playback playback,
            VideoIntegrationProperties.Upload upload) {
        var value = new VideoIntegrationProperties();
        value.setDailymotion(dailymotion);
        value.setPeertube(peertube);
        value.setPlayback(playback);
        value.setUpload(upload);

        var rumble = new VideoIntegrationProperties.Rumble();
        rumble.setHomeUrl("https://rumble.com/");
        value.setRumble(rumble);

        var http = new VideoIntegrationProperties.Http();
        http.setHealthConnectTimeoutMs(4000);
        http.setUploadConnectTimeoutMs(5000);
        http.setProbeTimeoutMs(6000);
        http.setRequestTimeoutMs(20000);
        http.setMultipartTimeoutMinutes(8);
        http.setResponseLimitBytes(262144);
        http.setUserAgent("ShadowMovies-health/1.0");
        value.setHttp(http);

        var schedule = new VideoIntegrationProperties.Schedule();
        schedule.setHealthIntervalMs(300000);
        schedule.setHealthInitialDelayMs(20000);
        schedule.setPruneCron("0 17 3 * * *");
        schedule.setProviderFailureThreshold(3);
        value.setSchedule(schedule);
        return value;
    }

    /** Default video configuration with nothing configured. */
    public static VideoIntegrationProperties video() {
        return video(
                dailymotion("", "", "", ""),
                peertube("", "", "", 0),
                playback(15000, 1),
                upload(-1));
    }

    /** Session lifetimes; the refresh lifetime is the only value tests vary. */
    public static SessionProperties session(long refreshTokenExpiration) {
        var value = new SessionProperties();
        value.setExpiration(300000);
        value.setRefreshTokenExpiration(refreshTokenExpiration);
        value.setSecret("test-secret-test-secret-test-secret-0123");
        value.setIssuer("shadowmovies");
        value.setPruneIntervalMs(3600000);
        return value;
    }

    /** Resource Storage connection. */
    public static FileStorageProperties media(String url, String key) {
        var value = new FileStorageProperties();
        value.setMiddlewareUrl(url);
        value.setProject("movie");
        value.setCleanupIntervalMs(5000);
        value.setKey(key);
        value.setConnectTimeoutMs(2000);
        value.setReadTimeoutMs(30000);
        return value;
    }

    /** Catalog sizes. */
    public static CatalogProperties catalog() {
        var value = new CatalogProperties();
        value.setPublicPageSize(24);
        value.setFeaturedSize(6);
        value.setTrendingSize(8);
        value.setRowSize(8);
        value.setFeaturedGroup("Featured");
        value.setTrendingGroup("Trending");
        return value;
    }

    /** Sign-in limits. */
    public static SecurityProperties security() {
        var value = new SecurityProperties();
        value.setBcryptStrength(4);
        return value;
    }

    /** Log shaping. */
    public static LoggingProperties logging() {
        var value = new LoggingProperties();
        value.setMaxBodyLength(40);
        value.setMask("***");
        return value;
    }

    /** Loads the production route rules for security tests. */
    public static RateLimitProperties rateLimits() {
        var environment = new StandardEnvironment();
        try {
            var config =
                    new YamlPropertySourceLoader()
                            .load(
                                    "rate limits",
                                    new ClassPathResource(
                                            "api-rate-limits.yml"));
            config.forEach(environment.getPropertySources()::addLast);
        } catch (IOException failure) {
            throw new UncheckedIOException(failure);
        }
        return Binder.get(environment)
                .bind("app.rate-limits", RateLimitProperties.class)
                .get();
    }
}

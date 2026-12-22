package com.movie.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;

class VideoIntegrationPropertiesTest {
    private ConfigurableApplicationContext context(String... properties) {
        return new SpringApplicationBuilder(VideoConfig.class)
                .web(WebApplicationType.NONE)
                .logStartupInfo(false)
                .run(properties);
    }

    @Test
    void bindsEveryValueFromTheYamlProfile() {
        try (var running = context()) {
            var properties = running.getBean(VideoIntegrationProperties.class);
            assertEquals("", properties.getDailymotion().getClientId());
            assertEquals("https://api.dailymotion.com", properties.getDailymotion().getApiUrl());
            assertEquals("", properties.getPeertube().getInstanceUrl());
            assertEquals(0, properties.getPeertube().getUploadChannel());
            assertEquals(15000, properties.getPlayback().getReadinessTimeoutMs());
            assertEquals(1, properties.getPlayback().getMaxRetries());
            assertEquals(-1L, properties.getUpload().getMaxBytes());
            assertEquals(2, properties.getUpload().getConcurrentUploads());
            assertEquals(4000, properties.getHttp().getHealthConnectTimeoutMs());
            assertEquals(3, properties.getSchedule().getProviderFailureThreshold());
        }
    }

    @Test
    void honorsEnvironmentVariableNames() {
        try (var running =
                context(
                        "--spring.profiles.active=prod",
                        "--DAILYMOTION_CLIENT_ID=client",
                        "--DAILYMOTION_CLIENT_SECRET=secret",
                        "--DAILYMOTION_PLAYER_ID=player",
                        "--DAILYMOTION_PROFILE_ID=profile",
                        "--PEERTUBE_INSTANCE_URL=https://video.example",
                        "--PEERTUBE_ALLOWED_ORIGINS=https://other.example,https://third.example",
                        "--PEERTUBE_UPLOAD_TOKEN=token",
                        "--PEERTUBE_UPLOAD_CHANNEL=10",
                        "--PLAYBACK_READINESS_TIMEOUT_MS=14000",
                        "--PLAYBACK_MAX_RETRIES=2",
                        "--VIDEO_UPLOAD_MAX_BYTES=4000000")) {
            var properties = running.getBean(VideoIntegrationProperties.class);
            assertEquals("client", properties.getDailymotion().getClientId());
            assertEquals("secret", properties.getDailymotion().getClientSecret());
            assertEquals("player", properties.getDailymotion().getPlayerId());
            assertEquals("profile", properties.getDailymotion().getProfileId());
            assertEquals("https://video.example", properties.getPeertube().getInstanceUrl());
            assertEquals(
                    "https://other.example,https://third.example",
                    properties.getPeertube().getAllowedOrigins());
            assertEquals("token", properties.getPeertube().getUploadToken());
            assertEquals(10, properties.getPeertube().getUploadChannel());
            assertEquals(14000, properties.getPlayback().getReadinessTimeoutMs());
            assertEquals(2, properties.getPlayback().getMaxRetries());
            assertEquals(4000000L, properties.getUpload().getMaxBytes());
        }
    }

    @Test
    void anOutOfRangeValueFailsAtStartup() {
        assertThrows(
                RuntimeException.class,
                () -> context("--spring.profiles.active=prod", "--PLAYBACK_MAX_RETRIES=99").close());
    }

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(VideoIntegrationProperties.class)
    static class VideoConfig {}
}

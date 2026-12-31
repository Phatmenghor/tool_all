package com.shadowtools.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.security.jwt.JWTGenerator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.context.PropertyPlaceholderAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class ProfileConfigurationTest {

    private final ApplicationContextRunner context =
            new ApplicationContextRunner()
                    .withInitializer(new ConfigDataApplicationContextInitializer())
                    .withConfiguration(
                            AutoConfigurations.of(PropertyPlaceholderAutoConfiguration.class))
                    .withUserConfiguration(
                            PropertyBinding.class,
                            RateLimitBinding.class,
                            JWTGenerator.class,
                            ProductionSecretsConfig.class);

    @ParameterizedTest
    @CsvSource({
        "local, localhost, local-shadowtools-media-key",
        "dev, localhost, local-shadowtools-media-key",
        "prod, prod-db, test-media-key"
    })
    void profilesBindSharedSettingsAndResolveDatabaseUrl(
            String profile, String databaseHost, String mediaKey) {
        ApplicationContextRunner profileContext = profile.equals("prod") ? production() : context;
        profileContext
                .withPropertyValues(
                        "spring.profiles.active=" + profile,
                        "APP_ADMIN_EMAIL=admin@example.test",
                        "DB_PASSWORD=test-db-password",
                        "JWT_SECRET=" + "j".repeat(64),
                        "REDIS_PASSWORD=test-redis-password",
                        "APP_ADMIN_PASSWORD=" + (profile.equals("prod") ? "" : "test-admin-password"))
                .run(
                        result -> {
                            assertThat(result).hasNotFailed();
                            AppProperties app = result.getBean(AppProperties.class);
                            assertThat(app.getMedia().getKey()).isEqualTo(mediaKey);
                            assertThat(app.getInit().getCreateAdmin()).isTrue();
                            assertThat(app.getInit().getAdminEmail())
                                    .isEqualTo("admin@example.test");
                            if (profile.equals("prod")) {
                                assertThat(app.getInit().getAdminPassword()).isEmpty();
                            } else {
                                assertThat(app.getInit().getAdminPassword()).isEqualTo("test-admin-password");
                            }
                            RateLimitProperties limits = result.getBean(RateLimitProperties.class);
                            assertThat(limits.isEnabled()).isTrue();
                            assertThat(limits.getRoutes()).containsKey("POST /api/v1/auth/login");
                            assertThat(limits.getFallback().getRequests()).isEqualTo(120);
                            assertThat(result.getEnvironment().getProperty("spring.datasource.url"))
                                    .isEqualTo(
                                            "jdbc:postgresql://"
                                                    + databaseHost
                                                    + ":5432/shadowtools");
                        });
    }

    @ParameterizedTest
    @CsvSource({
        "spring.datasource.password, DB_PASSWORD",
        "app.media.key, MEDIA_KEY",
        "app.site.ip-hash-salt, site.ipHashSalt",
        "jwt.secret, JWT_SECRET"
    })
    void prodRefusesBlankSecrets(String property, String diagnostic) {
        production()
                .withPropertyValues(property + "=")
                .run(
                        result ->
                                assertThat(result.getStartupFailure())
                                        .hasStackTraceContaining(diagnostic));
    }

    @ParameterizedTest
    @CsvSource({"dev", "local"})
    void devProfilesHaveNoCommittedPasswordsAndRequireEnvironmentValues(String profile) {
        context.withPropertyValues("spring.profiles.active=" + profile)
                .run(result -> assertThat(result).hasFailed());
    }

    @Test
    void prodHasNoRepositoryKnownServicePasswords() {
        context.withPropertyValues(
                        "spring.profiles.active=prod", "APP_ADMIN_EMAIL=admin@example.test",
                        "MEDIA_KEY=test-media-key",
                        "app.site.ip-hash-salt=test-salt", "jwt.secret=" + "j".repeat(64))
                .run(
                        result ->
                                assertThat(result.getStartupFailure())
                                        .hasStackTraceContaining("DB_PASSWORD must be set"));
        production()
                .run(
                        result ->
                                assertThat(result.getEnvironment().getProperty("spring.data.redis.password"))
                                        .doesNotContain("No1Access"));
    }

    @Test
    void aMissingNestedSettingFailsBinding() {
        new ApplicationContextRunner()
                .withUserConfiguration(PropertyBinding.class)
                .withPropertyValues("app.site.public-url=http://localhost:3000")
                .run(
                        result ->
                                assertThat(result.getStartupFailure())
                                        .hasStackTraceContaining("ipHashSalt"));
    }

    private ApplicationContextRunner production() {
        return context.withPropertyValues(
                "spring.profiles.active=prod",
                "APP_ADMIN_EMAIL=admin@example.test",
                "spring.datasource.password=test-db-password",
                "DB_HOST=prod-db",
                "MEDIA_KEY=test-media-key",
                "app.site.ip-hash-salt=test-salt",
                "jwt.secret=" + "j".repeat(64));
    }

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(RateLimitProperties.class)
    static class RateLimitBinding {}

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(AppProperties.class)
    static class PropertyBinding {}
}

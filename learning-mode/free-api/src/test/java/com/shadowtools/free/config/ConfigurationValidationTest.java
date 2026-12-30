package com.shadowtools.free.config;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import static org.assertj.core.api.Assertions.assertThat;

class ConfigurationValidationTest {
    private final ApplicationContextRunner context =
            new ApplicationContextRunner()
                    .withInitializer(new ConfigDataApplicationContextInitializer())
                    .withUserConfiguration(PropertiesConfiguration.class);

    @Test
    void localDefaultsConfigureMediaAndLeaveBridgeEmpty() {
        context.run(
                        app -> {
                            assertThat(app.getEnvironment().getDefaultProfiles())
                                    .containsExactly("local");
                            assertThat(app).doesNotHaveBean(ProductionSecrets.class);
                            assertThat(app.getBean(WebIntegrationProperties.class).getBridge())
                                    .isEmpty();
                            assertThat(app.getBean(MediaIntegrationProperties.class).getKey())
                                    .isEqualTo("local-shadowtools-media-key");
                        });
    }

    @Test
    void localHelperEnvironmentOverridesDatasourceAndServerSettings() {
        String systemEnvironment = StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME;
        String databaseUrl = "jdbc:h2:mem:play;MODE=PostgreSQL";
        String bridge = "test-bridge-token-0123456789-abcdefghij";
        context.withInitializer(
                        app ->
                                app.getEnvironment()
                                        .getPropertySources()
                                        .replace(
                                                systemEnvironment,
                                                new SystemEnvironmentPropertySource(
                                                        systemEnvironment,
                                                        Map.of(
                                                                "SPRING_DATASOURCE_URL", databaseUrl,
                                                                "SPRING_DATASOURCE_USERNAME", "sa",
                                                                "SPRING_DATASOURCE_PASSWORD",
                                                                        "helper-password",
                                                                "SERVER_ADDRESS", "127.0.0.1",
                                                                "SERVER_PORT", "18082",
                                                                "APP_WEB_BRIDGE", bridge))))
                .run(
                        app -> {
                            var binder = Binder.get(app.getEnvironment());
                            assertThat(binder.bind("spring.datasource.url", String.class).get())
                                    .isEqualTo(databaseUrl);
                            assertThat(
                                            binder.bind("spring.datasource.username", String.class)
                                                    .get())
                                    .isEqualTo("sa");
                            assertThat(
                                            binder.bind("spring.datasource.password", String.class)
                                                    .get())
                                    .isEqualTo("helper-password");
                            assertThat(binder.bind("server.address", String.class).get())
                                    .isEqualTo("127.0.0.1");
                            assertThat(binder.bind("server.port", Integer.class).get())
                                    .isEqualTo(18082);
                            assertThat(app.getBean(WebIntegrationProperties.class).getBridge())
                                    .isEqualTo(bridge);
                        });
    }

    @ParameterizedTest
    @ValueSource(strings = {"app.web.bridge", "app.media.key", "spring.datasource.password"})
    void productionRejectsEachBlankSecret(String property) {
        production()
                .withPropertyValues(property + "=")
                .run(
                        app ->
                                assertThat(app.getStartupFailure())
                                        .hasStackTraceContaining(property)
                                        .hasStackTraceContaining("must not be blank"));
    }

    @Test
    void productionAcceptsConfiguredSecrets() {
        production()
                .run(
                        app -> {
                            assertThat(app).hasSingleBean(ProductionSecrets.class);
                            assertThat(
                                            app.getEnvironment()
                                                    .getProperty("springdoc.api-docs.enabled"))
                                    .isEqualTo("false");
                        });
    }

    private ApplicationContextRunner production() {
        return context.withPropertyValues(
                "spring.profiles.active=prod",
                "FREE_BRIDGE=test-bridge-token-0123456789-abcdefghij",
                "MEDIA_KEY=test-media-key",
                "FREE_DB_PASSWORD=test-db-password");
    }

    @TestConfiguration(proxyBeanMethods = false)
    @ConfigurationPropertiesScan(basePackageClasses = MediaIntegrationProperties.class)
    static class PropertiesConfiguration {}
}

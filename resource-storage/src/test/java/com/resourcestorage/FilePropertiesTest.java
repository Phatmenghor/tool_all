package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.shared.enums.StorageMode;

import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;

class FilePropertiesTest {
    private static final String TEST_KEY = "bootstrap-project-key-for-configuration-test";

    @Test
    void localProfileStoresImagesInTheDatabase() {
        try (var context = context("--spring.profiles.active=local")) {
            var properties = context.getBean(FileProperties.class);
            assertEquals(StorageMode.DATABASE, properties.getStorage());
            assertEquals("movie", properties.getProject());
        }
    }

    @Test
    void devProfileStoresImagesInTheDatabase() {
        try (var context = context("--spring.profiles.active=dev")) {
            var properties = context.getBean(FileProperties.class);
            assertEquals(StorageMode.DATABASE, properties.getStorage());
        }
    }

    @Test
    void prodProfileReadsTheBootstrapKeyFromTheEnvironment() {
        try (var context =
                context(
                        "--spring.profiles.active=prod",
                        "--STORAGE_BOOTSTRAP_PROJECT_KEY=" + TEST_KEY,
                        "--STORAGE_ADMIN_KEY=admin",
                        "--DB_URL=jdbc:postgresql://localhost/none",
                        "--DB_USERNAME=u",
                        "--DB_PASSWORD=p")) {
            var properties = context.getBean(FileProperties.class);
            assertEquals(TEST_KEY, properties.getBootstrapProjectKey());
            assertEquals(StorageMode.FILE, properties.getStorage());
            assertEquals(StorageMode.FILESYSTEM, properties.getStorageMode());
            assertFalse(properties.toString().contains(TEST_KEY));
        }
    }

    private ConfigurableApplicationContext context(String... properties) {
        return new SpringApplicationBuilder(MediaConfig.class)
                .web(WebApplicationType.NONE)
                .logStartupInfo(false)
                .run(properties);
    }

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(FileProperties.class)
    static class MediaConfig {}
}

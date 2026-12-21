package com.shadowtools.free.config;

import org.flywaydb.core.Flyway;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
@Profile("prod")
class ProductionDatabaseConfiguration {
    @Bean
    FlywayMigrationStrategy migrateAfterValidatingSecrets(ProductionSecrets secrets) {
        return Flyway::migrate;
    }
}

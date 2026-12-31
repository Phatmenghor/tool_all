package com.shadowtools.config;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

/** Checks secrets that can be blank in development before production beans are initialized. */
@Configuration(proxyBeanMethods = false)
@Profile("prod")
class ProductionSecretsConfig {

    @Bean
    static BeanFactoryPostProcessor requireProductionSecrets(Environment environment) {
        return beanFactory -> {
            requireNonBlank(environment, "spring.datasource.password", "DB_PASSWORD");
            requireNonBlank(environment, "app.media.key", "MEDIA_KEY");
        };
    }

    private static void requireNonBlank(Environment environment, String property, String variable) {
        if (!StringUtils.hasText(environment.getProperty(property))) {
            throw new IllegalStateException(variable + " must be set in the prod profile.");
        }
    }
}

package com.movie.config;

import com.movie.features.middleware.media.config.MediaIntegrationProperties;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

@Configuration
@EnableJpaAuditing
@EnableConfigurationProperties({
    AdminProperties.class,
    CatalogProperties.class,
    LoggingProperties.class,
    SecurityProperties.class,
    VideoIntegrationProperties.class,
    MediaIntegrationProperties.class,
    RateLimitProperties.class,
    SessionProperties.class
})
public class ApplicationConfig {
    @Bean
    AuditorAware<String> auditorProvider() {
        return () ->
                Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
                        .filter(
                                authentication ->
                                        authentication.isAuthenticated()
                                                && !"anonymousUser"
                                                        .equals(authentication.getName()))
                        .map(authentication -> authentication.getName());
    }
}

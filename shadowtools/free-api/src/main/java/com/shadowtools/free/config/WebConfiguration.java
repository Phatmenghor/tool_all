package com.shadowtools.free.config;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfiguration {
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    WebMvcConfigurer cors(WebIntegrationProperties properties) {
        return new WebMvcConfigurer() {
            public void addCorsMappings(CorsRegistry r) {
                for (String path : new String[] {"/api/v1/**", "/v3/api-docs"})
                    r.addMapping(path)
                            .allowedOrigins(properties.getOrigin())
                            .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                            .allowedHeaders("Authorization", "Content-Type", "X-API-Key")
                            .exposedHeaders("X-RateLimit-Remaining");
            }
        };
    }
}

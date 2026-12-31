package com.shadowtools.free.config;

import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.constant.HeaderNames;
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
    WebMvcConfigurer cors() {
        return new WebMvcConfigurer() {
            public void addCorsMappings(CorsRegistry r) {
                for (String path : new String[] {ApiPaths.API_V1_ALL, ApiPaths.OPENAPI_DOCS})
                    r.addMapping(path)
                            .allowedOriginPatterns("*")
                            .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                            .allowedHeaders("Authorization", "Content-Type", HeaderNames.API_KEY)
                            .exposedHeaders(HeaderNames.RATE_LIMIT_REMAINING);
            }
        };
    }
}

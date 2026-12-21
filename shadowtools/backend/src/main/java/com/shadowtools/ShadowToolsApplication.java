package com.shadowtools;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Starts the ShadowTools backend. */
@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class ShadowToolsApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShadowToolsApplication.class, args);
    }
}

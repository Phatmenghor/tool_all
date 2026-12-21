package com.resourcestorage;

import com.resourcestorage.config.FileProperties;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@EnableConfigurationProperties(FileProperties.class)
@SpringBootApplication
public class ResourceStorageApplication {
    public static void main(String[] args) {
        SpringApplication.run(ResourceStorageApplication.class, args);
    }
}

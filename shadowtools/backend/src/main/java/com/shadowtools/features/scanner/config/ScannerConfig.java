package com.shadowtools.features.scanner.config;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/** Refuses to start when the test-only host exemption list is set in production. */
@Component
@RequiredArgsConstructor
public class ScannerConfig {

    private final ScannerProperties properties;
    private final Environment environment;

    @PostConstruct
    public void failFastOnUnsafeSwitch() {
        if (!properties.getTestAllowedHosts().isEmpty() && environment.acceptsProfiles(Profiles.of("prod"))) {
            throw new IllegalStateException(
                    "app.scanner.test-allowed-hosts must be empty in production");
        }
    }
}

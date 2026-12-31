package com.shadowtools.features.catalog.scanner.config;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import java.util.Arrays;
import org.springframework.stereotype.Component;

/** Refuses to start when the test-only host exemption list is set outside tests. */
@Component
@RequiredArgsConstructor
public class ScannerConfig {

    private final ScannerProperties properties;
    private final Environment environment;

    @PostConstruct
    public void failFastOnUnsafeSwitch() {
        if (!properties.getTestAllowedHosts().isEmpty() && !Arrays.equals(environment.getActiveProfiles(), new String[] {"test"})) {
            throw new IllegalStateException(
                    "app.scanner.test-allowed-hosts must be empty outside the isolated test profile");
        }
    }
}

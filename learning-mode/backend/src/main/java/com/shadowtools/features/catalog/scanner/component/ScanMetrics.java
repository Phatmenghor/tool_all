package com.shadowtools.features.catalog.scanner.component;

import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Aggregate counters only: scan type and outcome. No target ever becomes a tag or a log line. */
@Component
@RequiredArgsConstructor
public class ScanMetrics {

    private final MeterRegistry registry;

    public void count(String type, String outcome) {
        registry.counter("shadowtools.scanner.requests", "type", type, "outcome", outcome).increment();
    }
}

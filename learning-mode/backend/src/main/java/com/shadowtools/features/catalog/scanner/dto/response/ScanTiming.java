package com.shadowtools.features.catalog.scanner.dto.response;

/** Phase timings in milliseconds. */
public record ScanTiming(long dnsMs, long connectMs, long tlsMs, long ttfbMs, long totalMs) {}

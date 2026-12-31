package com.shadowtools.features.catalog.scanner.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/** Limits and switches for the public website scanner (prefix {@code app.scanner}). */
@Getter
@Setter
@ConfigurationProperties("app.scanner")
public class ScannerProperties {

    private boolean enabled = true;

    /**
     * Test-only: host names that skip the address policy and the port allow-list so tests can use
     * a local server. Must stay empty; startup fails when it is set in the {@code prod} profile.
     */
    private List<String> testAllowedHosts = List.of();

    private List<Integer> httpPorts = List.of(80, 443, 8000, 8008, 8080, 8443, 8888);
    private List<Integer> tlsPorts = List.of(443, 8443, 465, 636, 853, 993, 995);
    private List<String> dnsServers = List.of("1.1.1.1", "8.8.8.8");
    private int dnsServerPort = 53;

    private int connectTimeoutMs = 5_000;
    private int handshakeTimeoutMs = 5_000;
    private int readTimeoutMs = 5_000;
    private int dnsTimeoutMs = 3_000;

    private int httpDeadlineMs = 12_000;
    private int tlsDeadlineMs = 25_000;
    private int dnsDeadlineMs = 10_000;

    private int maxBodyBytes = 1_048_576;
    private int maxHeaderCount = 100;
    private int maxHeaderBytes = 16_384;
    private int maxRedirects = 5;

    private int workers = 16;
    private int queueSize = 16;
    private int perIpPerMinute = 40;
    private int globalPerMinute = 600;
}

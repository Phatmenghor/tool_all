package com.shadowtools.features.catalog.scanner.dto.response;

import java.util.List;
import java.util.Map;

public record TlsScanResponse(
        String outcome,
        String host,
        int port,
        String remoteAddress,
        Negotiated negotiated,
        Alpn alpn,
        List<Certificate> certificates,
        Long daysToExpiry,
        Boolean chainComplete,
        Trust trust,
        Map<String, Boolean> protocols,
        Map<String, List<Cipher>> ciphers,
        Hsts hsts,
        boolean partial,
        ScanTiming timing) {

    public record Negotiated(String protocol, String cipherSuite, String alpn) {}

    public record Alpn(List<String> offered, String negotiated, boolean http2) {}

    public record SubjectAltName(String type, String value) {}

    public record Certificate(
            int index,
            String role,
            String subject,
            String issuer,
            String serialNumber,
            String notBefore,
            String notAfter,
            long daysToExpiry,
            boolean expired,
            boolean selfSigned,
            boolean isCa,
            List<SubjectAltName> sans,
            String keyAlgorithm,
            int keySize,
            String signatureAlgorithm,
            String sha256Fingerprint,
            List<String> ocspUrls,
            List<String> crlUrls,
            List<String> caIssuerUrls) {}

    public record Trust(boolean trusted, String errorCode, boolean hostnameMatches) {}

    public record Cipher(String name, boolean forwardSecrecy) {}

    public record Hsts(
            boolean checked,
            boolean present,
            String header,
            Long maxAgeSeconds,
            boolean includeSubDomains,
            boolean preload) {}
}

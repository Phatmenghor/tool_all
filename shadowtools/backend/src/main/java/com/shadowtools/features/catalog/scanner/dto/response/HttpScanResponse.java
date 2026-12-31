package com.shadowtools.features.catalog.scanner.dto.response;

import java.util.List;

public record HttpScanResponse(
        String outcome,
        String finalUrl,
        Integer status,
        String statusText,
        String protocol,
        Boolean http2Supported,
        boolean http3Advertised,
        String altSvc,
        String remoteAddress,
        String tlsProtocol,
        List<Header> headers,
        String contentType,
        String contentEncoding,
        Long contentLength,
        long bodyBytes,
        boolean bodyTruncated,
        String bodySample,
        ScanTiming timing,
        int redirectCount,
        List<Hop> hops,
        long totalMs,
        Limits limits) {

    public record Header(String name, String value) {}

    public record Hop(
            int index,
            String url,
            String method,
            Integer status,
            String location,
            String remoteAddress,
            String tlsProtocol,
            boolean blocked,
            String blockReason,
            String error,
            ScanTiming timing) {}

    public record Limits(int maxBodyBytes, int totalDeadlineMs) {}
}

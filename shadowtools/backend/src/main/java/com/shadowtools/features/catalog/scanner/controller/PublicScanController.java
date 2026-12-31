package com.shadowtools.features.catalog.scanner.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.features.catalog.scanner.dto.request.DnsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.request.HttpScanRequest;
import com.shadowtools.features.catalog.scanner.dto.request.TlsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.DnsScanResponse;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse;
import com.shadowtools.features.catalog.scanner.service.DnsScanService;
import com.shadowtools.features.catalog.scanner.service.HttpScanService;
import com.shadowtools.features.catalog.scanner.service.TlsScanService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public website diagnostics: HTTP, TLS and DNS checks with SSRF protection. */
@RestController
@RequestMapping(ApiPaths.PUBLIC_SCAN)
@RequiredArgsConstructor
public class PublicScanController {

    private final HttpScanService httpService;
    private final TlsScanService tlsService;
    private final DnsScanService dnsService;
    private final ScanLimiter limiter;

    @PostMapping("/http")
    public ResponseEntity<ApiResponse<HttpScanResponse>> http(
            @Valid @RequestBody HttpScanRequest body, HttpServletRequest request) {
        limiter.check(ClientIpUtils.getClientIp(request));
        return ResponseEntity.ok(ApiResponse.success("HTTP scan completed", httpService.scan(body)));
    }

    @PostMapping("/tls")
    public ResponseEntity<ApiResponse<TlsScanResponse>> tls(
            @Valid @RequestBody TlsScanRequest body, HttpServletRequest request) {
        limiter.check(ClientIpUtils.getClientIp(request));
        return ResponseEntity.ok(ApiResponse.success("TLS scan completed", tlsService.scan(body)));
    }

    @PostMapping("/dns")
    public ResponseEntity<ApiResponse<DnsScanResponse>> dns(
            @Valid @RequestBody DnsScanRequest body, HttpServletRequest request) {
        limiter.check(ClientIpUtils.getClientIp(request));
        return ResponseEntity.ok(ApiResponse.success("DNS scan completed", dnsService.scan(body)));
    }
}

package com.shadowtools.features.catalog.scanner.controller;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.features.catalog.scanner.dto.request.RdapScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.RdapScanResponse;
import com.shadowtools.features.catalog.scanner.service.RdapScanService;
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

/** Public RDAP domain lookup (same limiter and SSRF guard as the other scans). */
@RestController
@RequestMapping(ApiPaths.PUBLIC_SCAN)
@RequiredArgsConstructor
public class PublicRdapController {

    private final RdapScanService rdapService;
    private final ScanLimiter limiter;

    @PostMapping("/rdap")
    public ResponseEntity<ApiResponse<RdapScanResponse>> rdap(
            @Valid @RequestBody RdapScanRequest body, HttpServletRequest request) {
        limiter.check(ClientIpUtils.getClientIp(request));
        return ResponseEntity.ok(ApiResponse.success("RDAP lookup completed", rdapService.scan(body)));
    }
}

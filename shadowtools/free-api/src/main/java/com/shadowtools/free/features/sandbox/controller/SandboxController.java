package com.shadowtools.free.features.sandbox.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.sandbox.dto.request.RestoreRecordRequest;
import com.shadowtools.free.features.sandbox.dto.response.SandboxExportResponse;
import com.shadowtools.free.features.sandbox.service.SandboxService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The caller's own sandbox: show, usage, statistics, reset, extend, restore and export. */
@RestController
@RequestMapping(ApiPaths.SANDBOX)
@RequiredArgsConstructor
public class SandboxController {

    private final SandboxService service;

    @GetMapping
    public ResponseEntity<ApiResponse<ApiKeyResponse>> get(HttpServletRequest request) {
        return ApiResponse.ok(service.describe(request), 200, "Sandbox retrieved successfully");
    }

    @GetMapping("/usage")
    public ResponseEntity<ApiResponse<ApiKeyUsageResponse>> usage(HttpServletRequest request) {
        return ApiResponse.ok(service.usage(request), 200, "Sandbox usage retrieved successfully");
    }

    @GetMapping("/statistics")
    public ResponseEntity<ApiResponse<ApiKeyStatisticsResponse>> statistics(HttpServletRequest request) {
        return ApiResponse.ok(service.statistics(request), 200, "Sandbox statistics retrieved successfully");
    }

    @GetMapping("/export")
    public ResponseEntity<ApiResponse<SandboxExportResponse>> export(HttpServletRequest request) {
        return ApiResponse.ok(service.export(request), 200, "Sandbox exported successfully");
    }

    @PostMapping("/reset")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> reset(HttpServletRequest request) {
        return ApiResponse.ok(service.reset(request, null), 200, "Sandbox reset successfully");
    }

    @PostMapping("/reset/ecommerce")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> resetEcommerce(HttpServletRequest request) {
        return ApiResponse.ok(service.reset(request, "ecommerce"), 200, "E-commerce data reset successfully");
    }

    @PostMapping("/reset/movie")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> resetMovie(HttpServletRequest request) {
        return ApiResponse.ok(service.reset(request, "movie"), 200, "Movie data reset successfully");
    }

    @PostMapping("/extend")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> extend(@Valid @RequestBody(required = false) ExtendApiKeyRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.extend(request, body), 200, "Sandbox extended successfully");
    }

    @PostMapping("/restore")
    public ResponseEntity<ApiResponse<ObjectNode>> restore(@Valid @RequestBody RestoreRecordRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.restore(request, body), 200, "Record restored successfully");
    }
}

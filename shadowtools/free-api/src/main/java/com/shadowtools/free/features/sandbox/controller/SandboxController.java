package com.shadowtools.free.features.sandbox.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.service.impl.SandboxService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sandbox")
@RequiredArgsConstructor
public class SandboxController {
    private final SandboxService service;

    @GetMapping
    @Operation(operationId = "get_api_v1_sandbox")
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return service.execute("sandbox", null, request);
    }

    @GetMapping("/usage")
    @Operation(operationId = "get_api_v1_sandbox_usage")
    public ResponseEntity<? extends ApiResponse<?>> usage(HttpServletRequest request) {
        return service.execute("sandbox/usage", null, request);
    }

    @GetMapping("/statistics")
    @Operation(operationId = "get_api_v1_sandbox_statistics")
    public ResponseEntity<? extends ApiResponse<?>> statistics(HttpServletRequest request) {
        return service.execute("sandbox/statistics", null, request);
    }

    @PostMapping("/reset")
    @Operation(operationId = "post_api_v1_sandbox_reset")
    public ResponseEntity<? extends ApiResponse<?>> reset(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("sandbox/reset", body, request);
    }

    @PostMapping("/reset/ecommerce")
    @Operation(operationId = "post_api_v1_sandbox_reset_ecommerce")
    public ResponseEntity<? extends ApiResponse<?>> resetEcommerce(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("sandbox/reset/ecommerce", body, request);
    }

    @PostMapping("/reset/movie")
    @Operation(operationId = "post_api_v1_sandbox_reset_movie")
    public ResponseEntity<? extends ApiResponse<?>> resetMovie(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("sandbox/reset/movie", body, request);
    }

    @PostMapping("/extend")
    @Operation(operationId = "post_api_v1_sandbox_extend")
    public ResponseEntity<? extends ApiResponse<?>> extend(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("sandbox/extend", body, request);
    }
}

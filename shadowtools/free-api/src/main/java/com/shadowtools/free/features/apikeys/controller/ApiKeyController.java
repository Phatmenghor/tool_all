package com.shadowtools.free.features.apikeys.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.apikeys.service.impl.ApiKeyManagementService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/api-keys")
@RequiredArgsConstructor
public class ApiKeyController {
    private final ApiKeyManagementService service;

    @GetMapping
    @Operation(operationId = "get_api_v1_api_keys")
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return service.execute("api-keys", 0, null, request);
    }

    @GetMapping("/all")
    @Operation(operationId = "get_api_v1_api_keys_all")
    public ResponseEntity<? extends ApiResponse<?>> listAll(HttpServletRequest request) {
        return service.execute("api-keys/all", 0, null, request);
    }

    @GetMapping("/{id}")
    @Operation(operationId = "get_api_v1_api_keys_id")
    public ResponseEntity<? extends ApiResponse<?>> get(
            @PathVariable long id, HttpServletRequest request) {
        return service.execute("api-keys/{id}", id, null, request);
    }

    @PostMapping
    @Operation(operationId = "post_api_v1_api_keys")
    public ResponseEntity<? extends ApiResponse<?>> create(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute("api-keys", 0, body, request);
    }

    @PutMapping("/{id}")
    @Operation(operationId = "put_api_v1_api_keys_id")
    public ResponseEntity<? extends ApiResponse<?>> put(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}", id, body, request);
    }

    @PatchMapping("/{id}")
    @Operation(operationId = "patch_api_v1_api_keys_id")
    public ResponseEntity<? extends ApiResponse<?>> patch(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}", id, body, request);
    }

    @DeleteMapping("/{id}")
    @Operation(operationId = "delete_api_v1_api_keys_id")
    public ResponseEntity<? extends ApiResponse<?>> delete(
            @PathVariable long id, HttpServletRequest request) {
        return service.execute("api-keys/{id}", id, null, request);
    }

    @PostMapping("/{id}/regenerate")
    @Operation(operationId = "post_api_v1_api_keys_id_regenerate")
    public ResponseEntity<? extends ApiResponse<?>> regenerate(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/regenerate", id, body, request);
    }

    @PostMapping("/{id}/extend")
    @Operation(operationId = "post_api_v1_api_keys_id_extend")
    public ResponseEntity<? extends ApiResponse<?>> extend(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/extend", id, body, request);
    }

    @PostMapping("/{id}/enable")
    @Operation(operationId = "post_api_v1_api_keys_id_enable")
    public ResponseEntity<? extends ApiResponse<?>> enable(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/enable", id, body, request);
    }

    @PostMapping("/{id}/disable")
    @Operation(operationId = "post_api_v1_api_keys_id_disable")
    public ResponseEntity<? extends ApiResponse<?>> disable(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/disable", id, body, request);
    }

    @PostMapping("/{id}/revoke")
    @Operation(operationId = "post_api_v1_api_keys_id_revoke")
    public ResponseEntity<? extends ApiResponse<?>> revoke(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/revoke", id, body, request);
    }

    @PostMapping("/{id}/reset")
    @Operation(operationId = "post_api_v1_api_keys_id_reset")
    public ResponseEntity<? extends ApiResponse<?>> reset(
            @PathVariable long id,
            @RequestBody(required = false) ObjectNode body,
            HttpServletRequest request) {
        return service.execute("api-keys/{id}/reset", id, body, request);
    }

    @GetMapping("/{id}/usage")
    @Operation(operationId = "get_api_v1_api_keys_id_usage")
    public ResponseEntity<? extends ApiResponse<?>> usage(
            @PathVariable long id, HttpServletRequest request) {
        return service.execute("api-keys/{id}/usage", id, null, request);
    }

    @GetMapping("/{id}/statistics")
    @Operation(operationId = "get_api_v1_api_keys_id_statistics")
    public ResponseEntity<? extends ApiResponse<?>> statistics(
            @PathVariable long id, HttpServletRequest request) {
        return service.execute("api-keys/{id}/statistics", id, null, request);
    }
}

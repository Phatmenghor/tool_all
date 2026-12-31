package com.shadowtools.free.features.sandbox.controller;

import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.dto.ApiResponse;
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

/**
 * The seven standard routes of a sandbox resource. A concrete controller only adds the
 * {@code @RestController} and {@code @RequestMapping} of its resource and any extra routes.
 *
 * <p>OpenAPI operation ids are generated for every route by {@code OpenApiConfiguration}.
 */
@RequiredArgsConstructor
public abstract class ResourceController {
    private final String resource;
    private final SandboxResourceService service;

    /** Get all with pagination: {@code ?page=1&size=10}. */
    @GetMapping
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return service.list(resource, false, request);
    }

    /** Get all without pagination. */
    @GetMapping("/all")
    public ResponseEntity<? extends ApiResponse<?>> listAll(HttpServletRequest request) {
        return service.list(resource, true, request);
    }

    /** Get one record by id. */
    @GetMapping("/{id}")
    public ResponseEntity<? extends ApiResponse<?>> get(
            @PathVariable long id, HttpServletRequest request) {
        return service.get(resource, id, request);
    }

    /** Create a record in the caller's sandbox. */
    @PostMapping
    public ResponseEntity<? extends ApiResponse<?>> create(
            @RequestBody(required = false) ResourceRequest body, HttpServletRequest request) {
        return service.save(resource, 0, body, request);
    }

    /** Replace a record. */
    @PutMapping("/{id}")
    public ResponseEntity<? extends ApiResponse<?>> put(
            @PathVariable long id,
            @RequestBody(required = false) ResourceRequest body,
            HttpServletRequest request) {
        return service.save(resource, id, body, request);
    }

    /** Change some fields of a record. */
    @PatchMapping("/{id}")
    public ResponseEntity<? extends ApiResponse<?>> patch(
            @PathVariable long id,
            @RequestBody(required = false) ResourceRequest body,
            HttpServletRequest request) {
        return service.save(resource, id, body, request);
    }

    /** Delete a record from the caller's sandbox. */
    @DeleteMapping("/{id}")
    public ResponseEntity<? extends ApiResponse<?>> delete(
            @PathVariable long id, HttpServletRequest request) {
        return service.delete(resource, id, request);
    }
}

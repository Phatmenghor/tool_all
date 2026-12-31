package com.shadowtools.free.features.auth.controller;

import com.shadowtools.free.features.auth.dto.filter.ApiKeyFilterRequest;
import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.shared.component.AccountBridge;
import com.shadowtools.free.shared.component.ListResponder;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Personal API key management; every route needs the signed-in owner's account. */
@RestController
@RequestMapping(ApiPaths.API_KEYS)
@RequiredArgsConstructor
public class ApiKeyController {

    /** Fields a list can be sorted, searched and selected by. */
    private static final Set<String> LIST_FIELDS = Set.of("id", "name", "status", "createdAt", "expiresAt");

    private final ApiKeyService service;
    private final AccountBridge account;
    private final ListResponder responder;

    @GetMapping
    public ResponseEntity<? extends ApiResponse<?>> list(
            @Valid @ModelAttribute ApiKeyFilterRequest filter, HttpServletRequest request) {
        return responder.respond("API keys", service.list(account.owner(request), filter), LIST_FIELDS, request.getParameterMap(), false);
    }

    @GetMapping("/all")
    public ResponseEntity<? extends ApiResponse<?>> listAll(
            @Valid @ModelAttribute ApiKeyFilterRequest filter, HttpServletRequest request) {
        return responder.respond("API keys", service.list(account.owner(request), filter), LIST_FIELDS, request.getParameterMap(), true);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> get(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.get(account.owner(request), id), 200, "API key retrieved successfully");
    }

    @PostMapping
    public ResponseEntity<ApiResponse<ApiKeyResponse>> create(
            @Valid @RequestBody CreateApiKeyRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.create(account.owner(request), body), 201, "API key created successfully");
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> put(
            @PathVariable long id, @Valid @RequestBody UpdateApiKeyRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.update(account.owner(request), id, body, true), 200, "API key updated successfully");
    }

    @PatchMapping("/{id}")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> patch(
            @PathVariable long id, @Valid @RequestBody UpdateApiKeyRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.update(account.owner(request), id, body, false), 200, "API key updated successfully");
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable long id, HttpServletRequest request) {
        service.delete(account.owner(request), id);

        return ApiResponse.ok(null, 200, "API key deleted successfully");
    }

    @PostMapping("/{id}/regenerate")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> regenerate(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.regenerate(account.owner(request), id), 200, "API key regenerated successfully");
    }

    @PostMapping("/{id}/extend")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> extend(
            @PathVariable long id, @Valid @RequestBody(required = false) ExtendApiKeyRequest body, HttpServletRequest request) {
        ExtendApiKeyRequest extend = body == null ? new ExtendApiKeyRequest() : body;

        return ApiResponse.ok(service.extend(account.owner(request), id, extend), 200, "API key extended successfully");
    }

    @PostMapping("/{id}/enable")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> enable(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.changeState(account.owner(request), id, ApiKeyState.ACTIVE), 200, "API key enabled successfully");
    }

    @PostMapping("/{id}/disable")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> disable(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.changeState(account.owner(request), id, ApiKeyState.DISABLED), 200, "API key disabled successfully");
    }

    @PostMapping("/{id}/revoke")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> revoke(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.changeState(account.owner(request), id, ApiKeyState.REVOKED), 200, "API key revoked successfully");
    }

    @PostMapping("/{id}/reset")
    public ResponseEntity<ApiResponse<ApiKeyResponse>> reset(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.reset(account.owner(request), id), 200, "API key data reset successfully");
    }

    @GetMapping("/{id}/usage")
    public ResponseEntity<ApiResponse<ApiKeyUsageResponse>> usage(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.usage(account.owner(request), id), 200, "API key usage retrieved successfully");
    }

    @GetMapping("/{id}/statistics")
    public ResponseEntity<ApiResponse<ApiKeyStatisticsResponse>> statistics(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(service.statistics(account.owner(request), id), 200, "API key statistics retrieved successfully");
    }
}

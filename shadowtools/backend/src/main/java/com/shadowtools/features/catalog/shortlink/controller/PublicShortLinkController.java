package com.shadowtools.features.catalog.shortlink.controller;

import org.springframework.http.HttpHeaders;

import com.shadowtools.shared.constants.HeaderNames;

import com.shadowtools.features.catalog.shortlink.constant.ShortLinkConstants;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.shortlink.dto.request.ShortLinkCreateRequest;
import com.shadowtools.features.catalog.shortlink.dto.request.ShortLinkResolveRequest;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkAliasResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkCreateResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkDeleteResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkManageResponse;
import com.shadowtools.features.catalog.shortlink.dto.response.ShortLinkResolveResponse;
import com.shadowtools.features.catalog.shortlink.service.ShortLinkService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Anonymous short links: create, resolve, manage with a one-time token. */
@RestController
@RequestMapping(ApiPaths.PUBLIC_SHORT_LINKS)
@RequiredArgsConstructor
public class PublicShortLinkController {

    private final ShortLinkService service;

    @PostMapping
    public ResponseEntity<ApiResponse<ShortLinkCreateResponse>> create(
            @Valid @RequestBody ShortLinkCreateRequest body, HttpServletRequest request) {
        ShortLinkCreateResponse data = service.create(body, ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .header(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE)
                .body(ApiResponse.success("Short link created", data));
    }

    @GetMapping(ShortLinkConstants.RESOLVE)
    public ResponseEntity<ApiResponse<ShortLinkResolveResponse>> resolve(
            @PathVariable String code, HttpServletRequest request, HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE); // also kept on 401/404/410
        return ResponseEntity.ok(
                ApiResponse.success("Short link resolved", service.resolve(code, null, ClientIpUtils.getClientIp(request))));
    }

    @PostMapping(ShortLinkConstants.RESOLVE)
    public ResponseEntity<ApiResponse<ShortLinkResolveResponse>> resolveWithPassword(
            @PathVariable String code,
            @Valid @RequestBody ShortLinkResolveRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE);
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Short link resolved",
                        service.resolve(code, body.getPassword(), ClientIpUtils.getClientIp(request))));
    }

    @GetMapping(ShortLinkConstants.MANAGE)
    public ResponseEntity<ApiResponse<ShortLinkManageResponse>> manage(
            @PathVariable String code,
            @RequestHeader(value = HeaderNames.MANAGE_TOKEN, required = false) String token,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE);
        return ResponseEntity.ok(ApiResponse.success("Short link statistics", service.manage(code, token)));
    }

    @DeleteMapping(ShortLinkConstants.MANAGE)
    public ResponseEntity<ApiResponse<ShortLinkDeleteResponse>> delete(
            @PathVariable String code,
            @RequestHeader(value = HeaderNames.MANAGE_TOKEN, required = false) String token,
            HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE);
        return ResponseEntity.ok(ApiResponse.success("Short link deleted", service.delete(code, token)));
    }

    @GetMapping(ShortLinkConstants.ALIAS)
    public ResponseEntity<ApiResponse<ShortLinkAliasResponse>> alias(@PathVariable String alias) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, HeaderNames.NO_STORE)
                .body(ApiResponse.success("Alias checked", service.alias(alias)));
    }
}

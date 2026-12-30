package com.shadowtools.features.shortlink.controller;

import com.shadowtools.features.shortlink.dto.request.ShortLinkCreateRequest;
import com.shadowtools.features.shortlink.dto.request.ShortLinkResolveRequest;
import com.shadowtools.features.shortlink.dto.response.ShortLinkAliasResponse;
import com.shadowtools.features.shortlink.dto.response.ShortLinkCreateResponse;
import com.shadowtools.features.shortlink.dto.response.ShortLinkDeleteResponse;
import com.shadowtools.features.shortlink.dto.response.ShortLinkManageResponse;
import com.shadowtools.features.shortlink.dto.response.ShortLinkResolveResponse;
import com.shadowtools.features.shortlink.service.ShortLinkService;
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
@RequestMapping("/api/v1/public/short-links")
@RequiredArgsConstructor
public class PublicShortLinkController {

    /** Any code except the literal "alias", so /alias/{alias} is never ambiguous (e.g. alias "manage"). */
    static final String CODE = "(?!alias$)[A-Za-z0-9_-]{1,64}";
    static final String NO_STORE = "no-store";
    static final String TOKEN_HEADER = "X-Manage-Token";

    private final ShortLinkService service;

    @PostMapping
    public ResponseEntity<ApiResponse<ShortLinkCreateResponse>> create(
            @Valid @RequestBody ShortLinkCreateRequest body, HttpServletRequest request) {
        ShortLinkCreateResponse data = service.create(body, ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .header("Cache-Control", NO_STORE)
                .body(ApiResponse.success("Short link created", data));
    }

    @GetMapping("/{code:" + CODE + "}/resolve")
    public ResponseEntity<ApiResponse<ShortLinkResolveResponse>> resolve(
            @PathVariable String code, HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", NO_STORE); // also kept on 401/404/410
        return ResponseEntity.ok(
                ApiResponse.success("Short link resolved", service.resolve(code, null, ClientIpUtils.getClientIp(request))));
    }

    @PostMapping("/{code:" + CODE + "}/resolve")
    public ResponseEntity<ApiResponse<ShortLinkResolveResponse>> resolveWithPassword(
            @PathVariable String code,
            @Valid @RequestBody ShortLinkResolveRequest body,
            HttpServletRequest request,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", NO_STORE);
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Short link resolved",
                        service.resolve(code, body.getPassword(), ClientIpUtils.getClientIp(request))));
    }

    @GetMapping("/{code:" + CODE + "}/manage")
    public ResponseEntity<ApiResponse<ShortLinkManageResponse>> manage(
            @PathVariable String code,
            @RequestHeader(value = TOKEN_HEADER, required = false) String token,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", NO_STORE);
        return ResponseEntity.ok(ApiResponse.success("Short link statistics", service.manage(code, token)));
    }

    @DeleteMapping("/{code:" + CODE + "}/manage")
    public ResponseEntity<ApiResponse<ShortLinkDeleteResponse>> delete(
            @PathVariable String code,
            @RequestHeader(value = TOKEN_HEADER, required = false) String token,
            HttpServletResponse response) {
        response.setHeader("Cache-Control", NO_STORE);
        return ResponseEntity.ok(ApiResponse.success("Short link deleted", service.delete(code, token)));
    }

    @GetMapping("/alias/{alias}")
    public ResponseEntity<ApiResponse<ShortLinkAliasResponse>> alias(@PathVariable String alias) {
        return ResponseEntity.ok()
                .header("Cache-Control", NO_STORE)
                .body(ApiResponse.success("Alias checked", service.alias(alias)));
    }
}

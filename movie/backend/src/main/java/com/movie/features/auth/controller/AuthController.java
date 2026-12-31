package com.movie.features.auth.controller;

import com.movie.exception.ApiException;
import com.movie.exception.Errors;
import com.movie.exception.ExpiredSessionException;
import com.movie.features.auth.dto.request.Credentials;
import com.movie.features.auth.dto.response.IssuedSession;
import com.movie.features.auth.dto.response.LoginResponse;
import com.movie.features.auth.service.AuthService;
import com.movie.security.Security;
import com.movie.shared.component.AuthRequestPolicy;
import com.movie.shared.component.RefreshCookie;
import com.movie.shared.constant.AuthHttp;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

/** Handles authentication requests and sets or clears the refresh cookie. */
@RestController
@RequestMapping(ApiPaths.AUTH)
@RequiredArgsConstructor
public class AuthController {
    private final AuthService auth;
    private final AuthRequestPolicy policy;
    private final RefreshCookie cookies;

    @PostMapping(ApiPaths.LOGIN)
    public ResponseEntity<ApiResponse<LoginResponse>> login(
            @Valid @RequestBody Credentials credentials,
            @CookieValue(AuthHttp.REFRESH_COOKIE) Optional<String> previous,
            HttpServletRequest request) {
        policy.checkLogin(request, credentials.getEmail());
        var session =
                auth.login(credentials, previous)
                        .orElseThrow(
                                () ->
                                        new ApiException(
                                                HttpStatus.UNAUTHORIZED,
                                                AuthHttp.INVALID_CREDENTIALS,
                                                Errors.message(
                                                        request, AuthHttp.INVALID_CREDENTIALS),
                                                Map.of()));
        return sessionResponse(request, session, AuthHttp.SIGNED_IN);
    }

    @PostMapping(ApiPaths.REFRESH)
    public ResponseEntity<ApiResponse<LoginResponse>> refresh(
            @CookieValue(AuthHttp.REFRESH_COOKIE) Optional<String> token,
            HttpServletRequest request) {
        policy.checkOrigin(request);
        var session =
                token.flatMap(auth::refresh)
                        .orElseThrow(() -> new ExpiredSessionException(cookies.clear(request)));
        return sessionResponse(request, session, AuthHttp.SESSION_REFRESHED);
    }

    @PostMapping(ApiPaths.LOGOUT)
    public ResponseEntity<ApiResponse<Void>> logout(
            @CookieValue(AuthHttp.REFRESH_COOKIE) Optional<String> token,
            @AuthenticationPrincipal Security.Principal actor,
            HttpServletRequest request) {
        policy.checkOrigin(request);
        auth.logout(token, Optional.ofNullable(actor));
        return response(
                ApiResponse.success(Errors.message(request, AuthHttp.SIGNED_OUT)),
                cookies.clear(request));
    }

    private ResponseEntity<ApiResponse<LoginResponse>> sessionResponse(
            HttpServletRequest request, IssuedSession session, String messageCode) {
        return response(
                ApiResponse.success(Errors.message(request, messageCode), session.getResponse()),
                cookies.issue(request, session));
    }

    private static <T> ResponseEntity<ApiResponse<T>> response(
            ApiResponse<T> body, ResponseCookie cookie) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie.toString()).body(body);
    }
}

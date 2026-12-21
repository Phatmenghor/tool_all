package com.movie.shared.component;

import com.movie.config.SecurityProperties;
import com.movie.exception.ApiException;
import com.movie.security.RedisRequestLimits;
import com.movie.shared.constant.AuthHttp;

import jakarta.servlet.http.HttpServletRequest;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

/** Validates browser auth requests and applies the login account budget. */
@Component
@RequiredArgsConstructor
public class AuthRequestPolicy {
    private final SecurityProperties properties;
    private final RedisRequestLimits limits;

    public void checkLogin(HttpServletRequest request, String email) {
        checkOrigin(request);
        limits.checkLoginAccount(email);
    }

    public void checkOrigin(HttpServletRequest request) {
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (!AuthHttp.REQUEST_MARKER_VALUE.equals(request.getHeader(AuthHttp.REQUEST_MARKER))
                || (origin != null && !properties.getAllowedOrigins().contains(origin))) {
            throw ApiException.forbidden("Access denied");
        }
    }

    public boolean secureCookie(HttpServletRequest request) {
        return properties.isSecureCookies() || request.isSecure();
    }
}

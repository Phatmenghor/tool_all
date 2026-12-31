package com.resourcestorage.features.storage.controller;

import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.shared.constant.ApiPaths;
import com.resourcestorage.shared.constant.StorageHeaders;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;
import java.util.Collections;

/** Authorizes media writes before MVC can parse the multipart body. */
@RequiredArgsConstructor
public final class ProjectKeyFilter extends OncePerRequestFilter {

    static final String PROJECT_CODE_ATTRIBUTE = "com.resourcestorage.storage.projectCode";

    private static final RequestMatcher PROTECTED_ROUTES = protectedRoutes();

    private final ProjectKeyGuard projectKeys;
    private final HandlerExceptionResolver exceptionResolver;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !PROTECTED_ROUTES.matches(request);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var values = Collections.list(request.getHeaders(StorageHeaders.PROJECT_KEY));
        String key = values.isEmpty() ? null : String.join(",", values).strip();
        try {
            request.setAttribute(PROJECT_CODE_ATTRIBUTE, projectKeys.authorize(key));
        } catch (RuntimeException error) {
            if (exceptionResolver.resolveException(request, response, null, error) == null) {
                throw error;
            }
            return;
        }

        chain.doFilter(request, response);
    }

    private static RequestMatcher protectedRoutes() {
        var paths = PathPatternRequestMatcher.withDefaults();
        return new OrRequestMatcher(
                paths.matcher(HttpMethod.POST, ApiPaths.UPLOAD),
                paths.matcher(HttpMethod.POST, ApiPaths.MULTI_UPLOAD),
                paths.matcher(HttpMethod.DELETE, ApiPaths.DELETE));
    }
}

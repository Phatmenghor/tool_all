package com.movie.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.exception.ApiException;
import com.movie.exception.Errors;
import com.movie.shared.constant.ApiPaths;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ServletRequestPathUtils;

import java.io.IOException;

/** Enforces endpoint client budgets before authentication and controller execution. */
@RequiredArgsConstructor
public class ApiRateLimitFilter extends OncePerRequestFilter {
    private final RedisRequestLimits limits;
    private final ObjectMapper mapper;
    private final Errors errors;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        var path = ServletRequestPathUtils.parseAndCache(request).pathWithinApplication();
        if (ApiPaths.isApi(path.value())) {
            try {
                limits.checkClient(request, path);
            } catch (ApiException failure) {
                failure.getHeaders()
                        .forEach(
                                (key, values) ->
                                        values.forEach(value -> response.addHeader(key, value)));
                errors.write(
                        mapper,
                        response,
                        HttpStatus.valueOf(failure.getStatusCode().value()),
                        new ServletWebRequest(request));
                return;
            }
        }
        chain.doFilter(request, response);
    }
}

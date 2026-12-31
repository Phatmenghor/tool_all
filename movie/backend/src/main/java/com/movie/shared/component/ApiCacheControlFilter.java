package com.movie.shared.component;

import com.movie.shared.constant.ApiPaths;
import com.movie.shared.constant.HttpValues;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/** Applies the API cache policy before security or MVC can commit a response. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ApiCacheControlFilter extends OncePerRequestFilter {
    @Override
    protected boolean shouldNotFilterErrorDispatch() {
        return false;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (ApiPaths.isApi(path) || path.equals(ApiPaths.ERROR)) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, HttpValues.NO_STORE);
        }
        chain.doFilter(request, response);
    }
}

package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.constant.HeaderNames;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Limits each address to a number of requests per second on each public API endpoint, with or without a key. */
@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements WebMvcConfigurer, HandlerInterceptor {

    private final RateLimiter limiter;

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns(ApiPaths.API_V1_ALL, ApiPaths.INTERNAL_SETTINGS);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        // Browsers' preflight requests are never counted
        if ("OPTIONS".equals(request.getMethod())) {
            return true;
        }

        response.setHeader(HeaderNames.CACHE_CONTROL, HeaderNames.NO_STORE);
        response.setHeader(HeaderNames.CONTENT_TYPE_OPTIONS, HeaderNames.NOSNIFF);

        // An endpoint is its route pattern, so every id of it shares one budget
        String method = "HEAD".equals(request.getMethod()) ? "GET" : request.getMethod();
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        int remaining = limiter.consume(request.getRemoteAddr() + " " + method + " " + pattern);
        response.setHeader(HeaderNames.RATE_LIMIT_REMAINING, String.valueOf(remaining));

        return true;
    }
}

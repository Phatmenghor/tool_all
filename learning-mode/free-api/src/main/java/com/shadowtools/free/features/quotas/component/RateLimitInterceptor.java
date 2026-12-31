package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.features.auth.repository.ApiKeyRepository;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.constant.HeaderNames;
import com.shadowtools.free.shared.constant.TimeConstants;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Applies request quotas (per address or key, per owner and per route) to the public API routes. */
@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements WebMvcConfigurer, HandlerInterceptor {

        private final PolicyRepository policies;
    private final ApiKeyRepository keys;
    private final RateLimiter limiter;
    private final TransactionTemplate tx;
    private final Clock clock;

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

        // The policy row is locked while counting, so concurrent requests cannot slip past a limit
        Integer remaining = tx.execute(status -> count(request));
        response.setHeader(HeaderNames.RATE_LIMIT_REMAINING, String.valueOf(remaining));

        return true;
    }

    /** Counts one request against every limit that applies; returns the smallest number of requests left. */
    private int count(HttpServletRequest request) {
        Policy policy = policies.lockCurrent();
        String pattern = (String) request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String method = "HEAD".equals(request.getMethod()) ? "GET" : request.getMethod();
        String route = method + " " + pattern;
        String address = "ip" + DigestHasher.hash(request.getRemoteAddr());

        // The settings route is for the service bridge: only its route budget counts
        if (ApiPaths.INTERNAL_SETTINGS.equals(pattern)) {
            return limiter.consumeRoute(route, address);
        }

        // A live key counts under its own scope and its owner's; everyone else counts by address
        String secret = request.getHeader(HeaderNames.API_KEY);
        ApiKey key = secret == null
                ? null
                : keys.findByDigestAndStateAndExpiresGreaterThan(DigestHasher.hash(secret), ApiKeyState.ACTIVE, clock.millis()).orElse(null);
        String scope = key == null ? address : "box" + key.getId();
        int perMinute = key == null ? policy.getGuestMinute() : policy.getKeyMinute();
        int perDay = key == null ? policy.getGuestDay() : policy.getKeyDay();

        // An owner may use up to twice a key's limit across all of their keys
        if (key != null) {
            String owner = "owner" + DigestHasher.hash(key.getOwnerId());
            limiter.consume(owner, TimeConstants.MINUTE, perMinute * 2);
            limiter.consume(owner, TimeConstants.DAY, perDay * 2);
        }

        // Video playback has its own, smaller allowance
        if (request.getRequestURI().matches(".*/(video|stream|trailer)")) {
            limiter.consume("media" + scope, TimeConstants.MINUTE, policy.getVideoMinute());
        }
        limiter.consume(scope, TimeConstants.DAY, perDay);

        return Math.min(limiter.consume(scope, TimeConstants.MINUTE, perMinute), limiter.consumeRoute(route, scope));
    }
}

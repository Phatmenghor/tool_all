package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.shared.component.AccountBridge;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.HexFormat;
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

/** Limits each visitor (an address, or the website account it calls for) to a number of requests per second on each public API endpoint, with or without a key. */
@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements WebMvcConfigurer, HandlerInterceptor {

    private final RateLimiter limiter;
    private final AccountBridge bridge;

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
        int remaining = limiter.consume(visitor(request) + " " + method + " " + pattern);
        response.setHeader(HeaderNames.RATE_LIMIT_REMAINING, String.valueOf(remaining));

        return true;
    }

    /**
     * The website's own calls all come from its server's address, so they count per signed-in account. An IPv6 visitor
     * holds a whole /64, so that is what counts, not each address in it.
     */
    private String visitor(HttpServletRequest request) {
        if (request.getHeader(HeaderNames.SERVICE_TOKEN) != null) {
            try {
                return "account " + bridge.owner(request);
            } catch (ApiException wrongToken) {
                // counted by address below; the route itself refuses the call
            }
        }
        String address = request.getRemoteAddr();
        if (address.indexOf(':') < 0) return address;
        try {
            // a literal address with ':' is parsed, never looked up
            byte[] bytes = InetAddress.getByName(address).getAddress();
            return bytes.length == 16 ? HexFormat.of().formatHex(bytes, 0, 8) : address;
        } catch (UnknownHostException unreadable) {
            return address;
        }
    }
}

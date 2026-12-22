package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.config.RateLimitProperties;
import com.shadowtools.free.config.RateLimitProperties.Budget;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import static com.shadowtools.free.exception.ApiException.require;

/** Applies request quotas to public API routes. */
@Component
@RequiredArgsConstructor
public class RateLimitInterceptor implements WebMvcConfigurer, HandlerInterceptor {
    private final JdbcTemplate db;
    private final Clock clock;
    private final TransactionTemplate tx;
    private final RateLimitProperties limits;

    public void addInterceptors(InterceptorRegistry r) {
        r.addInterceptor(this).addPathPatterns("/api/v1/**", "/internal/settings");
    }

    int consume(String scope, long duration, int limit) {
        long start = clock.millis() / duration * duration;
        String key = duration + "-" + scope;
        var hits =
                db.queryForList(
                        "select hits from counters where scope_key=? and window_start=?",
                        Long.class,
                        key,
                        start);
        long next = hits.isEmpty() ? 1 : hits.getFirst() + 1;
        require(next <= limit, 429, "RATE_LIMIT_EXCEEDED");
        if (next == 1) db.update("insert into counters values(?,?,1)", key, start);
        else
            db.update(
                    "update counters set hits=? where scope_key=? and window_start=?",
                    next,
                    key,
                    start);
        return limit - (int) next;
    }

    public boolean preHandle(HttpServletRequest r, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equals(r.getMethod())) return true;
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Content-Type-Options", "nosniff");
        Integer remaining =
                tx.execute(
                        status -> {
                            var p = db.queryForMap("select * from policy where id=1 for update");
                            String pattern =
                                    (String) r.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
                            String method = "HEAD".equals(r.getMethod()) ? "GET" : r.getMethod();
                            String route = method + " " + pattern;
                            if ("/internal/settings".equals(pattern)) {
                                return consumeRoute(route, "ip" + ApiKeyService.hash(r.getRemoteAddr()));
                            }
                            String key = r.getHeader("X-API-Key");
                            var found =
                                    key == null
                                            ? List.<Map<String, Object>>of()
                                            : db.queryForList(
                                                    "select id,owner_id from boxes where digest=?"
                                                            + " and state='ACTIVE' and expires>?",
                                                    ApiKeyService.hash(key),
                                                    clock.millis());
                            String scope =
                                    found.isEmpty()
                                            ? "ip" + ApiKeyService.hash(r.getRemoteAddr())
                                            : "box" + found.getFirst().get("id");
                            String prefix = found.isEmpty() ? "guest" : "key";
                            int min = (int) p.get(prefix + "_minute"),
                                    day = (int) p.get(prefix + "_day");
                            if (!found.isEmpty()) {
                                String owner =
                                        "owner"
                                                + ApiKeyService.hash(
                                                        found.getFirst()
                                                                .get("owner_id")
                                                                .toString());
                                consume(owner, 60000, min * 2);
                                consume(owner, ApiKeyService.DAY, day * 2);
                            }
                            if (r.getRequestURI().matches(".*/(video|stream|trailer)"))
                                consume("media" + scope, 60000, (int) p.get("video_minute"));
                            consume(scope, ApiKeyService.DAY, day);
                            return Math.min(consume(scope, 60000, min), consumeRoute(route, scope));
                        });
        response.setHeader("X-RateLimit-Remaining", String.valueOf(remaining));
        return true;
    }

    private int consumeRoute(String route, String scope) {
        Budget budget = limits.getRoutes().get(route);
        if (budget == null) {
            route = "fallback";
            budget = limits.getFallback();
        }
        String counter = "route" + ApiKeyService.hash(route + ":" + scope);
        return consume(counter, budget.getSeconds() * 1000L, budget.getRequests());
    }

    @Scheduled(fixedDelay = 3600000)
    public void prune() {
        long longestSeconds = limits.getFallback().getSeconds();
        for (Budget budget : limits.getRoutes().values()) {
            longestSeconds = Math.max(longestSeconds, budget.getSeconds());
        }
        long retention = Math.max(ApiKeyService.DAY, longestSeconds * 1000L);
        db.update("delete from counters where window_start<?", clock.millis() - retention);
        db.update("delete from sessions where expires<=?", clock.millis());
    }
}

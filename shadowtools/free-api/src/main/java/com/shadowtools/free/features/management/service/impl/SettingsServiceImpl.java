package com.shadowtools.free.features.management.service.impl;

import com.shadowtools.free.features.management.service.SettingsService;
import com.shadowtools.free.shared.component.AccountBridge;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;

@Service
@RequiredArgsConstructor
public class SettingsServiceImpl implements SettingsService {
    private final AccountBridge bridge;
    private final JdbcTemplate db;
    private final Clock clock;

    Map<String, Object> policy() {
        var result = new TreeMap<String, Object>();
        db.queryForMap("select * from policy where id=1")
                .forEach((k, v) -> result.put(k.toLowerCase(Locale.ROOT), v));
        result.remove("id");
        return result;
    }

    @Override
    public Map<String, Object> read(HttpServletRequest r) {
        bridge.owner(r);
        return Map.of(
                "policy",
                policy(),
                "keys",
                db.queryForObject("select count(*) from boxes", Long.class),
                "requests",
                db.queryForObject("select coalesce(sum(hits),0) from boxes", Long.class),
                "uploads",
                db.queryForObject("select count(*) from uploads", Long.class));
    }

    @Transactional
    @Override
    public Map<String, Object> save(Map<String, Object> body, HttpServletRequest r) {
        String actor = bridge.owner(r);
        var current = policy();
        require(body.keySet().equals(current.keySet()), 400, "INVALID_SETTINGS");
        current.forEach(
                (k, v) -> {
                    Object value = body.get(k);
                    require(
                            v instanceof Boolean
                                    ? value instanceof Boolean
                                    : value instanceof Integer i
                                            && i > 0
                                            && i <= (k.equals("max_days") ? 90 : 1000000),
                            400,
                            "INVALID_SETTINGS");
                    db.update("update policy set " + k + "=? where id=1", value);
                });
        db.update(
                "insert into audit_events values(?,?,?)",
                actor,
                clock.millis(),
                "settings updated");
        return read(r);
    }
}

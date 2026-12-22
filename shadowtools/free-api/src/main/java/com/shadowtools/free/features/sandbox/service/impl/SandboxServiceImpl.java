package com.shadowtools.free.features.sandbox.service.impl;

import com.shadowtools.free.features.sandbox.service.SandboxService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Manages sandbox expiry and reset operations. */
@Service
@RequiredArgsConstructor
public class SandboxServiceImpl implements SandboxService {
    private final ApiKeyService keys;
    private final SandboxAccess access;
    private final ObjectMapper json;
    private final JdbcTemplate db;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(
            String path, ObjectNode input, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, "sandbox", "");
        var body = input == null ? json.createObjectNode() : input;
        int days = (int) policy.get("max_days");
        if (path.equals("sandbox/reset")) keys.reset(box);
        if (path.contains("/reset"))
            db.update(
                    "delete from edits where box_id=? and resource like ?",
                    box,
                    path.endsWith("reset")
                            ? "%"
                            : path.substring(path.lastIndexOf('/') + 1) + "/%");
        if (path.endsWith("/extend")) {
            long old = db.queryForObject("select expires from boxes where id=?", Long.class, box);
            long end = keys.expiry(body, old, days);
            require(end > old, 400, ErrorCode.INVALID_EXTENSION);
            db.update("update boxes set expires=? where id=?", end, box);
        }
        if (path.endsWith("/usage")) return ok(keys.usage(box), 200);
        if (path.endsWith("/statistics")) return ok(keys.statistics(box), 200);
        return ok(keys.details(box), 200);
    }
}

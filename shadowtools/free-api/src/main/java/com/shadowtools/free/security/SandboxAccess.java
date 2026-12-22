package com.shadowtools.free.security;

import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.quotas.component.RequestStatsFilter;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.constant.PublicResources.GUEST_READABLE;

@Service
@RequiredArgsConstructor
public class SandboxAccess {
    private final ApiKeyService keys;
    private final AuthenticationService practice;
    private final ResourceRepository repository;
    private final JdbcTemplate db;

    public Map<String, Object> policy(boolean lock) {
        var policy =
                db.queryForMap("select * from policy where id=1" + (lock ? " for update" : ""));
        require(!Boolean.TRUE.equals(policy.get("maintenance")), 503, "MAINTENANCE");
        return policy;
    }

    public long authorize(
            HttpServletRequest request,
            Map<String, Object> policy,
            String module,
            String resource) {
        require(!Boolean.FALSE.equals(policy.get(module)), 503, "MODULE_DISABLED");
        boolean publicRead = request.getMethod().equals("GET") && GUEST_READABLE.contains(resource);
        long box = keys.authenticate(request.getHeader("X-API-Key"), publicRead);
        request.setAttribute(RequestStatsFilter.BOX_ATTRIBUTE, box);
        String header = request.getHeader("Authorization");
        if (header != null && !module.equals("auth")) {
            var user = practice.current(box, header, repository);
            require(user.path("roleId").asLong() == 1 || publicRead, 403, "ADMIN_REQUIRED");
        }
        return box;
    }
}

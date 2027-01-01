package com.shadowtools.free.security;

import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.features.quotas.component.RequestStatsFilter;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.constant.HeaderNames;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.constant.PublicResources.GUEST_READABLE;

@Service
@RequiredArgsConstructor
public class SandboxAccess {
    private final ApiKeyService keys;
    private final AuthenticationService practice;
    private final ResourceRepository repository;
    private final PolicyRepository policies;

    /** The platform policy (locked until the transaction ends when {@code lock}); 503 during maintenance. */
    public Policy policy(boolean lock) {
        Policy policy = lock ? policies.lockCurrent() : policies.current();
        require(!policy.isMaintenance(), 503, "MAINTENANCE");

        return policy;
    }

    public long authorize(
            HttpServletRequest request,
            Policy policy,
            String module,
            String resource) {
        require(policy.isEnabled(module), 503, "MODULE_DISABLED");
        boolean publicRead = request.getMethod().equals("GET") && GUEST_READABLE.contains(resource);
        String key = request.getHeader(HeaderNames.API_KEY);
        // The practice APIs work without a key; sign-up, users and files stay behind a personal one
        boolean shared = key == null && (module.equals("ecommerce") || module.equals("movie"));
        long box = shared ? keys.sharedSandbox() : keys.authenticate(key, publicRead);
        request.setAttribute(RequestStatsFilter.BOX_ATTRIBUTE, box);
        String header = request.getHeader("Authorization");
        if (header != null && !module.equals("auth")) {
            var user = practice.current(box, header, repository);
            require(user.path("roleId").asLong() == 1 || publicRead, 403, "ADMIN_REQUIRED");
        }
        return box;
    }
}

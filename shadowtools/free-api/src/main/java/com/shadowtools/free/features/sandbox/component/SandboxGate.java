package com.shadowtools.free.features.sandbox.component;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import com.shadowtools.free.shared.constant.HeaderNames;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Opens the sandbox a request's API key belongs to, unless the platform is in maintenance. */
@Component
@RequiredArgsConstructor
public class SandboxGate {

    private final PolicyRepository policy;
    private final ApiKeyService keys;

    /** The sandbox id of the request's key; a guest (no key) gets 0 when {@code guest} is allowed. */
    public long open(HttpServletRequest request, boolean guest) {
        require(!policy.isMaintenance(), 503, "MAINTENANCE");

        return keys.authenticate(request.getHeader(HeaderNames.API_KEY), guest);
    }
}

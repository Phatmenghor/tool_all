package com.shadowtools.free.features.apikeys.service.impl;

import com.shadowtools.free.features.apikeys.service.ApiKeyManagementService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.component.AccountBridge;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;

@Service
@RequiredArgsConstructor
public class ApiKeyManagementServiceImpl implements ApiKeyManagementService {
    private final AccountBridge bridge;
    private final ApiKeyService keys;
    private final SandboxAccess access;
    private final ObjectMapper json;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(
            String path, long id, ObjectNode input, HttpServletRequest request) {
        require(!path.contains("{id}") || id > 0, 400, "INVALID_ID");
        String method = request.getMethod();
        var policy = access.policy(path.equals("api-keys") && method.equals("POST"));
        var body = input == null ? json.createObjectNode() : input;
        return keys.manage(
                bridge.owner(request),
                path,
                id,
                method,
                body,
                request,
                (int) policy.get("max_days"),
                (int) policy.get("max_keys"));
    }
}

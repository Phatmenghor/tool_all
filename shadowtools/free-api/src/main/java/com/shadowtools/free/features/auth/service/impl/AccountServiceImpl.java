package com.shadowtools.free.features.auth.service.impl;

import com.shadowtools.free.features.auth.service.AccountService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AccountServiceImpl implements AccountService {
    private final AuthenticationService practice;
    private final ResourceRepository repository;
    private final SandboxAccess access;
    private final ObjectMapper json;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(
            String path, ObjectNode input, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, "auth", "");
        var body = input == null ? json.createObjectNode() : input;
        return practice.handle(
                repository,
                box,
                path,
                request.getHeader("Authorization"),
                body,
                (int) policy.get("max_records"));
    }
}

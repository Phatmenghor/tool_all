package com.shadowtools.free.features.sandbox.service.impl;

import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.component.RecordValidator;
import com.shadowtools.free.features.sandbox.repository.EditRepository;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.features.sandbox.service.AbstractCrudService;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.component.ResourceLabels;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.specification.ResourceSpecification;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Handles authorized reads and writes for sandbox resources. */
@Service
@Transactional
public class SandboxResourceServiceImpl extends AbstractCrudService implements SandboxResourceService {
    private final SandboxAccess access;

    public SandboxResourceServiceImpl(
            ResourceRepository repository,
            AuthenticationService practice,
            Clock clock,
            EditRepository edits,
            SeedRepository samples,
            ObjectMapper json,
            RecordValidator validator,
            SandboxAccess access) {
        super(repository, practice, clock, edits, samples, json, validator);
        this.access = access;
    }

    private long authorize(
            String resource, HttpServletRequest request, Policy policy) {
        return access.authorize(request, policy, resource.split("/")[0], resource);
    }

    @Override
    public ResponseEntity<? extends ApiResponse<?>> list(
            String resource, boolean all, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = authorize(resource, request, policy);
        return ResourceSpecification.list(
                ResourceLabels.plural(resource),
                repository.visible(box, resource).values(),
                samples.schema(resource).getFields(),
                request.getParameterMap(),
                all);
    }

    @Override
    public ResponseEntity<? extends ApiResponse<?>> get(
            String resource, long id, HttpServletRequest request) {
        require(id > 0, 400, ErrorCode.INVALID_ID);
        long box = authorize(resource, request, access.policy(false));
        return ok(
                find(box, resource, id),
                200,
                ResourceLabels.singular(resource) + " retrieved successfully");
    }

    @Override
    public ResponseEntity<? extends ApiResponse<?>> save(
            String resource, long id, ResourceRequest input, HttpServletRequest request) {
        require(request.getMethod().equals("POST") || id > 0, 400, ErrorCode.INVALID_ID);
        var policy = access.policy(false);
        long box = authorize(resource, request, policy);
        var body = input == null ? json.createObjectNode() : input.getFields();
        return write(resource, id, box, body, request.getMethod(), policy.getMaxRecords());
    }

    @Override
    public ResponseEntity<? extends ApiResponse<?>> delete(
            String resource, long id, HttpServletRequest request) {
        require(id > 0, 400, ErrorCode.INVALID_ID);
        var policy = access.policy(false);
        return remove(
                resource,
                id,
                authorize(resource, request, policy),
                policy.getMaxRecords());
    }
}

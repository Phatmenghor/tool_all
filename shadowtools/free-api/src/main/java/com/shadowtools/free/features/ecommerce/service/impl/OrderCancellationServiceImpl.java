package com.shadowtools.free.features.ecommerce.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.ecommerce.service.OrderCancellationService;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Cancels orders within the caller's sandbox. */
@Service
@RequiredArgsConstructor
public class OrderCancellationServiceImpl implements OrderCancellationService {

    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Override
    @Transactional
    public ObjectNode cancel(HttpServletRequest request, long id) {
        require(id > 0, 400, ErrorCode.INVALID_ID);
        Policy policy = access.policy(false);
        long box = access.authorize(request, policy, "ecommerce", "ecommerce/orders");

        // The order must exist and not be cancelled already
        ObjectNode order = repository.visible(box, "ecommerce/orders").get(id);
        require(order != null, 404, ErrorCode.NOT_FOUND);
        require(!order.path("status").asText().equals("CANCELLED"), 409, ErrorCode.ALREADY_CANCELLED);

        ObjectNode cancelled = order.deepCopy().put("status", "CANCELLED");
        repository.save(box, "ecommerce/orders", id, cancelled, policy.getMaxRecords());

        return cancelled;
    }
}

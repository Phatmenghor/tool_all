package com.shadowtools.free.features.ecommerce.order.service.impl;

import com.shadowtools.free.features.ecommerce.order.service.OrderCancellationService;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Cancels orders within the caller's sandbox. */
@Service
@RequiredArgsConstructor
public class OrderCancellationServiceImpl implements OrderCancellationService {
    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> cancel(long id, HttpServletRequest request) {
        String base = "ecommerce/orders";
        require(id > 0, 400, ErrorCode.INVALID_ID);
        String module = base.split("/")[0];
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, base);
        var rows = repository.visible(box, base);
        var old = rows.get(id);
        require(old != null, 404, ErrorCode.NOT_FOUND);
        require(!old.path("status").asText().equals("CANCELLED"), 409, ErrorCode.ALREADY_CANCELLED);
        var cancelled = old.deepCopy().put("status", "CANCELLED");
        repository.save(box, base, id, cancelled, (int) policy.get("max_records"));
        return ok(cancelled, 200);
    }
}

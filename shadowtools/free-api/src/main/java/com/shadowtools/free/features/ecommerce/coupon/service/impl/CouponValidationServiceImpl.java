package com.shadowtools.free.features.ecommerce.coupon.service.impl;

import com.shadowtools.free.features.ecommerce.coupon.service.CouponValidationService;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Looks up active coupons in the caller's sandbox. */
@Service
@RequiredArgsConstructor
public class CouponValidationServiceImpl implements CouponValidationService {
    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> validate(
            ResourceRequest input, HttpServletRequest request) {
        String base = "ecommerce/coupons";
        String module = base.split("/")[0];
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, base);
        var rows = repository.visible(box, base);
        var b = input == null ? JsonNodeFactory.instance.objectNode() : input.getFields();
        var coupon =
                rows.values().stream()
                        .filter(row -> row.path("code").asText().equals(b.path("code").asText()))
                        .filter(row -> row.path("status").asText().equals("ACTIVE"))
                        .findFirst()
                        .orElseThrow(() -> new ApiException(404, ErrorCode.INVALID_COUPON));
        return ok(coupon, 200);
    }
}

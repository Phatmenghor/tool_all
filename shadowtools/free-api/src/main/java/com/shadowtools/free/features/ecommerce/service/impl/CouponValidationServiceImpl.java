package com.shadowtools.free.features.ecommerce.service.impl;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.ecommerce.dto.request.ValidateCouponRequest;
import com.shadowtools.free.features.ecommerce.service.CouponValidationService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Looks up active coupons in the caller's sandbox. */
@Service
@RequiredArgsConstructor
public class CouponValidationServiceImpl implements CouponValidationService {

    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Override
    @Transactional
    public ObjectNode validate(HttpServletRequest request, ValidateCouponRequest body) {
        long box = access.authorize(request, access.policy(false), "ecommerce", "ecommerce/coupons");
        String code = body == null || body.getCode() == null ? "" : body.getCode();

        // Only an active coupon with exactly this code is valid
        return repository.visible(box, "ecommerce/coupons").values().stream()
                .filter(coupon -> coupon.path("code").asText().equals(code))
                .filter(coupon -> coupon.path("status").asText().equals("ACTIVE"))
                .findFirst()
                .orElseThrow(() -> new ApiException(404, ErrorCode.INVALID_COUPON));
    }
}

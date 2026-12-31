package com.shadowtools.free.features.ecommerce.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.dto.request.ValidateCouponRequest;
import com.shadowtools.free.features.ecommerce.service.CouponValidationService;
import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/coupons resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_COUPONS)
public class CouponController extends ResourceController {
    private final CouponValidationService couponService;

    public CouponController(SandboxResourceService service, CouponValidationService couponService) {
        super("ecommerce/coupons", service);
        this.couponService = couponService;
    }

    @PostMapping("/validate")
    public ResponseEntity<ApiResponse<ObjectNode>> validate(@RequestBody(required = false) ValidateCouponRequest body, HttpServletRequest request) {
        return ApiResponse.ok(couponService.validate(request, body), 200, "Coupon is valid");
    }
}

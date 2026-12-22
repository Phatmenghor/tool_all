package com.shadowtools.free.features.ecommerce.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.dto.request.ValidateCouponRequest;
import jakarta.servlet.http.HttpServletRequest;

/** Checks coupon codes against the caller's sandbox. */
public interface CouponValidationService {

    /** The active coupon with this code; 404 when there is none. */
    ObjectNode validate(HttpServletRequest request, ValidateCouponRequest body);
}

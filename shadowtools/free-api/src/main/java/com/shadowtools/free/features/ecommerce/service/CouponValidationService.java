package com.shadowtools.free.features.ecommerce.service;

import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of CouponValidationService; see CouponValidationServiceImpl. */
public interface CouponValidationService {

    ResponseEntity<? extends ApiResponse<?>> validate(ResourceRequest input, HttpServletRequest request);
}

package com.shadowtools.free.features.ecommerce.coupon.service;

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

/** Contract of CouponValidationService; see CouponValidationServiceImpl. */
public interface CouponValidationService {

    ResponseEntity<? extends ApiResponse<?>> validate(ResourceRequest input, HttpServletRequest request);
}

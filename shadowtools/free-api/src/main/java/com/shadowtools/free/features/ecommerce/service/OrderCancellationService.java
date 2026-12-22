package com.shadowtools.free.features.ecommerce.service;

import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of OrderCancellationService; see OrderCancellationServiceImpl. */
public interface OrderCancellationService {

    ResponseEntity<? extends ApiResponse<?>> cancel(long id, HttpServletRequest request);
}

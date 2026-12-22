package com.shadowtools.free.features.ecommerce.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of CheckoutService; see CheckoutServiceImpl. */
public interface CheckoutService {

    ResponseEntity<? extends ApiResponse<?>> checkout(long box, ObjectNode b, int limit);

    ResponseEntity<? extends ApiResponse<?>> execute(ObjectNode input, HttpServletRequest request);
}

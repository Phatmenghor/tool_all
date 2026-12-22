package com.shadowtools.free.features.ecommerce.order.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of CheckoutService; see CheckoutServiceImpl. */
public interface CheckoutService {

    ResponseEntity<? extends ApiResponse<?>> checkout(long box, ObjectNode b, int limit);

    ResponseEntity<? extends ApiResponse<?>> execute(ObjectNode input, HttpServletRequest request);
}

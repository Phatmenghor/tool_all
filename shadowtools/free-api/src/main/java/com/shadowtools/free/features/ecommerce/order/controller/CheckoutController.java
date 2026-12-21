package com.shadowtools.free.features.ecommerce.order.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.order.service.impl.CheckoutService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ecommerce/checkout")
@RequiredArgsConstructor
public class CheckoutController {
    private final CheckoutService service;

    @PostMapping
    @Operation(operationId = "post_api_v1_ecommerce_checkout")
    public ResponseEntity<? extends ApiResponse<?>> create(
            @RequestBody(required = false) ObjectNode body, HttpServletRequest request) {
        return service.execute(body, request);
    }
}

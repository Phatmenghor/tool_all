package com.shadowtools.free.features.ecommerce.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.dto.request.CheckoutRequest;
import com.shadowtools.free.features.ecommerce.service.CheckoutService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.ECOMMERCE_CHECKOUT)
@RequiredArgsConstructor
public class CheckoutController {
    private final CheckoutService service;

    @PostMapping
    public ResponseEntity<ApiResponse<ObjectNode>> create(@RequestBody(required = false) CheckoutRequest body, HttpServletRequest request) {
        return ApiResponse.ok(service.checkout(request, body), 201, "Order created successfully");
    }
}

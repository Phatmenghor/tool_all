package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.service.DashboardService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.ECOMMERCE_DASHBOARD)
@RequiredArgsConstructor
public class EcommerceDashboardController {
    private final DashboardService service;

    @GetMapping("/summary")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_summary")
    public ResponseEntity<? extends ApiResponse<?>> summary(HttpServletRequest request) {
        return service.execute("ecommerce", "summary", request);
    }

    @GetMapping("/sales")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_sales")
    public ResponseEntity<? extends ApiResponse<?>> sales(HttpServletRequest request) {
        return service.execute("ecommerce", "sales", request);
    }

    @GetMapping("/revenue")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_revenue")
    public ResponseEntity<? extends ApiResponse<?>> revenue(HttpServletRequest request) {
        return service.execute("ecommerce", "revenue", request);
    }

    @GetMapping("/top-products")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_top_products")
    public ResponseEntity<? extends ApiResponse<?>> topProducts(HttpServletRequest request) {
        return service.execute("ecommerce", "top-products", request);
    }

    @GetMapping("/recent-orders")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_recent_orders")
    public ResponseEntity<? extends ApiResponse<?>> recentOrders(HttpServletRequest request) {
        return service.execute("ecommerce", "recent-orders", request);
    }

    @GetMapping("/low-stock")
    @Operation(operationId = "get_api_v1_ecommerce_dashboard_low_stock")
    public ResponseEntity<? extends ApiResponse<?>> lowStock(HttpServletRequest request) {
        return service.execute("ecommerce", "low-stock", request);
    }
}

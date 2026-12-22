package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.ecommerce.service.OrderCancellationService;
import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.service.ResourceRelationService;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/orders resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/orders")
public class OrderController extends ResourceController {
    private static final String RESOURCE = "ecommerce/orders";
    private final ResourceRelationService relationsService;
    private final OrderCancellationService cancelService;

    public OrderController(SandboxResourceService service, ResourceRelationService relationsService, OrderCancellationService cancelService) {
        super(RESOURCE, service);
        this.relationsService = relationsService;
        this.cancelService = cancelService;
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<? extends ApiResponse<?>> cancel(
            @PathVariable long id,
            @RequestBody(required = false) ResourceRequest body,
            HttpServletRequest request) {
        return cancelService.cancel(id, request);
    }

    @GetMapping("/{id}/items")
    public ResponseEntity<? extends ApiResponse<?>> items(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "items", id, request);
    }
}

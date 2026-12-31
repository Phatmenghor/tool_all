package com.shadowtools.free.features.ecommerce.controller;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.service.OrderCancellationService;
import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.ResourceRelationService;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/orders resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_ORDERS)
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
    public ResponseEntity<ApiResponse<ObjectNode>> cancel(@PathVariable long id, HttpServletRequest request) {
        return ApiResponse.ok(cancelService.cancel(request, id), 200, "Order cancelled successfully");
    }

    @GetMapping("/{id}/items")
    public ResponseEntity<? extends ApiResponse<?>> items(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "items", id, request);
    }
}

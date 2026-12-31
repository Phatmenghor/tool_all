package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.ResourceRelationService;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/products resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_PRODUCTS)
public class ProductController extends ResourceController {
    private static final String RESOURCE = "ecommerce/products";
    private final ResourceRelationService relationsService;

    public ProductController(SandboxResourceService service, ResourceRelationService relationsService) {
        super(RESOURCE, service);
        this.relationsService = relationsService;
    }

    @GetMapping("/{id}/reviews")
    public ResponseEntity<? extends ApiResponse<?>> reviews(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "reviews", id, request);
    }

    @GetMapping("/{id}/related")
    public ResponseEntity<? extends ApiResponse<?>> related(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "related", id, request);
    }
}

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

/** Routes of the ecommerce/categories resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_CATEGORIES)
public class CategoryController extends ResourceController {
    private static final String RESOURCE = "ecommerce/categories";
    private final ResourceRelationService relationsService;

    public CategoryController(SandboxResourceService service, ResourceRelationService relationsService) {
        super(RESOURCE, service);
        this.relationsService = relationsService;
    }

    @GetMapping("/{id}/products")
    public ResponseEntity<? extends ApiResponse<?>> products(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "products", id, request);
    }
}

package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/reviews resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/reviews")
public class EcommerceReviewController extends ResourceController {
    public EcommerceReviewController(SandboxResourceService service) {
        super("ecommerce/reviews", service);
    }
}

package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/cart-items resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/cart-items")
public class CartItemController extends ResourceController {
    public CartItemController(SandboxResourceService service) {
        super("ecommerce/cart-items", service);
    }
}

package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/wishlists resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/wishlists")
public class WishlistController extends ResourceController {
    public WishlistController(SandboxResourceService service) {
        super("ecommerce/wishlists", service);
    }
}

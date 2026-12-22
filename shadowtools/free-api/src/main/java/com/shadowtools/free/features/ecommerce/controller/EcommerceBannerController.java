package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/banners resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/banners")
public class EcommerceBannerController extends ResourceController {
    public EcommerceBannerController(SandboxResourceService service) {
        super("ecommerce/banners", service);
    }
}

package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/banners resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_BANNERS)
public class EcommerceBannerController extends ResourceController {
    public EcommerceBannerController(SandboxResourceService service) {
        super("ecommerce/banners", service);
    }
}

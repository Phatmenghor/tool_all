package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/addresses resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/addresses")
public class AddressController extends ResourceController {
    public AddressController(SandboxResourceService service) {
        super("ecommerce/addresses", service);
    }
}

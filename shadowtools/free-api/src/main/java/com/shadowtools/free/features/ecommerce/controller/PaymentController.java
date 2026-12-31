package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/payments resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_PAYMENTS)
public class PaymentController extends ResourceController {
    public PaymentController(SandboxResourceService service) {
        super("ecommerce/payments", service);
    }
}

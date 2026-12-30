package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/payments resource. */
@RestController
@RequestMapping("/api/v1/ecommerce/payments")
public class PaymentController extends ResourceController {
    public PaymentController(SandboxResourceService service) {
        super("ecommerce/payments", service);
    }
}

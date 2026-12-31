package com.shadowtools.free.features.ecommerce.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the ecommerce/order-items resource. */
@RestController
@RequestMapping(ApiPaths.ECOMMERCE_ORDER_ITEMS)
public class OrderItemController extends ResourceController {
    public OrderItemController(SandboxResourceService service) {
        super("ecommerce/order-items", service);
    }
}

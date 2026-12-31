package com.shadowtools.free.features.auth.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the users resource. */
@RestController
@RequestMapping(ApiPaths.USERS)
public class UserController extends ResourceController {
    public UserController(SandboxResourceService service) {
        super("users", service);
    }
}

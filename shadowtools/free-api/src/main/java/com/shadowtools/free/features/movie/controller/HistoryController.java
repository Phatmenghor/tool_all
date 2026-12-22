package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/histories resource. */
@RestController
@RequestMapping("/api/v1/movie/histories")
public class HistoryController extends ResourceController {
    public HistoryController(SandboxResourceService service) {
        super("movie/histories", service);
    }
}

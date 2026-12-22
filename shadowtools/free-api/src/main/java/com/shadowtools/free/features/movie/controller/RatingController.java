package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/ratings resource. */
@RestController
@RequestMapping("/api/v1/movie/ratings")
public class RatingController extends ResourceController {
    public RatingController(SandboxResourceService service) {
        super("movie/ratings", service);
    }
}

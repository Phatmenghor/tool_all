package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/banners resource. */
@RestController
@RequestMapping("/api/v1/movie/banners")
public class MovieBannerController extends ResourceController {
    public MovieBannerController(SandboxResourceService service) {
        super("movie/banners", service);
    }
}

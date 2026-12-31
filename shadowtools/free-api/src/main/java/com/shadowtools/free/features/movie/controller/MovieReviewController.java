package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/reviews resource. */
@RestController
@RequestMapping(ApiPaths.MOVIE_REVIEWS)
public class MovieReviewController extends ResourceController {
    public MovieReviewController(SandboxResourceService service) {
        super("movie/reviews", service);
    }
}

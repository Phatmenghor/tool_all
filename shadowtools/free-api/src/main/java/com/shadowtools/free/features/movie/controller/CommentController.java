package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/comments resource. */
@RestController
@RequestMapping(ApiPaths.MOVIE_COMMENTS)
public class CommentController extends ResourceController {
    public CommentController(SandboxResourceService service) {
        super("movie/comments", service);
    }
}

package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/comments resource. */
@RestController
@RequestMapping("/api/v1/movie/comments")
public class CommentController extends ResourceController {
    public CommentController(SandboxResourceService service) {
        super("movie/comments", service);
    }
}

package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/histories resource. */
@RestController
@RequestMapping(ApiPaths.MOVIE_HISTORIES)
public class HistoryController extends ResourceController {
    public HistoryController(SandboxResourceService service) {
        super("movie/histories", service);
    }
}

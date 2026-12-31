package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.controller.ResourceController;
import com.shadowtools.free.features.sandbox.service.ResourceRelationService;
import com.shadowtools.free.features.sandbox.service.SandboxResourceService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Routes of the movie/directors resource. */
@RestController
@RequestMapping(ApiPaths.MOVIE_DIRECTORS)
public class DirectorController extends ResourceController {
    private static final String RESOURCE = "movie/directors";
    private final ResourceRelationService relationsService;

    public DirectorController(SandboxResourceService service, ResourceRelationService relationsService) {
        super(RESOURCE, service);
        this.relationsService = relationsService;
    }

    @GetMapping("/{id}/movies")
    public ResponseEntity<? extends ApiResponse<?>> movies(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "movies", id, request);
    }
}

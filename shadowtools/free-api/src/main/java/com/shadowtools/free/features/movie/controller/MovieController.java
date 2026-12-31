package com.shadowtools.free.features.movie.controller;

import java.util.List;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.media.service.RandomMediaService;
import com.shadowtools.free.features.movie.models.MovieListing;
import com.shadowtools.free.features.movie.service.MovieDiscoveryService;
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

/** Routes of the movie/movies resource. */
@RestController
@RequestMapping(ApiPaths.MOVIE_MOVIES)
public class MovieController extends ResourceController {
    private static final String RESOURCE = "movie/movies";
    private final ResourceRelationService relationsService;
    private final MovieDiscoveryService moviesService;
    private final RandomMediaService mediaService;

    public MovieController(SandboxResourceService service, ResourceRelationService relationsService, MovieDiscoveryService moviesService, RandomMediaService mediaService) {
        super(RESOURCE, service);
        this.relationsService = relationsService;
        this.moviesService = moviesService;
        this.mediaService = mediaService;
    }

    @GetMapping("/trending")
    public ResponseEntity<ApiResponse<List<ObjectNode>>> trending(HttpServletRequest request) {
        return ApiResponse.ok(moviesService.list(request, MovieListing.TRENDING), 200, "Movies retrieved successfully");
    }

    @GetMapping("/popular")
    public ResponseEntity<ApiResponse<List<ObjectNode>>> popular(HttpServletRequest request) {
        return ApiResponse.ok(moviesService.list(request, MovieListing.POPULAR), 200, "Movies retrieved successfully");
    }

    @GetMapping("/latest")
    public ResponseEntity<ApiResponse<List<ObjectNode>>> latest(HttpServletRequest request) {
        return ApiResponse.ok(moviesService.list(request, MovieListing.LATEST), 200, "Movies retrieved successfully");
    }

    @GetMapping("/featured")
    public ResponseEntity<ApiResponse<List<ObjectNode>>> featured(HttpServletRequest request) {
        return ApiResponse.ok(moviesService.list(request, MovieListing.FEATURED), 200, "Movies retrieved successfully");
    }

    @GetMapping("/top-rated")
    public ResponseEntity<ApiResponse<List<ObjectNode>>> topRated(HttpServletRequest request) {
        return ApiResponse.ok(moviesService.list(request, MovieListing.TOP_RATED), 200, "Movies retrieved successfully");
    }

    @GetMapping("/{id}/related")
    public ResponseEntity<? extends ApiResponse<?>> related(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "related", id, request);
    }

    @GetMapping("/{id}/reviews")
    public ResponseEntity<? extends ApiResponse<?>> reviews(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "reviews", id, request);
    }

    @GetMapping("/{id}/comments")
    public ResponseEntity<? extends ApiResponse<?>> comments(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "comments", id, request);
    }

    @GetMapping("/{id}/ratings")
    public ResponseEntity<? extends ApiResponse<?>> ratings(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "ratings", id, request);
    }

    @GetMapping({"/{id}/stream", "/{id}/trailer"})
    public ResponseEntity<?> video(@PathVariable long id, HttpServletRequest request) {
        return mediaService.video(request, id);
    }
}

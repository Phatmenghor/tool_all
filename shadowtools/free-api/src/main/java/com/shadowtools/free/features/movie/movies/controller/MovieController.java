package com.shadowtools.free.features.movie.movies.controller;

import com.shadowtools.free.features.media.service.impl.MediaService;
import com.shadowtools.free.features.movie.movies.service.impl.MovieDiscoveryService;
import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.service.impl.ResourceRelationService;
import com.shadowtools.free.features.sandbox.service.impl.SandboxResourceService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/movie/movies")
@RequiredArgsConstructor
public class MovieController {
    private static final String RESOURCE = "movie/movies";

    private final SandboxResourceService service;
    private final ResourceRelationService relationsService;
    private final MovieDiscoveryService moviesService;
    private final MediaService mediaService;

    @GetMapping
    @Operation(operationId = "get_api_v1_movie_movies")
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return service.list(RESOURCE, false, request);
    }

    @GetMapping("/all")
    @Operation(operationId = "get_api_v1_movie_movies_all")
    public ResponseEntity<? extends ApiResponse<?>> listAll(HttpServletRequest request) {
        return service.list(RESOURCE, true, request);
    }

    @GetMapping("/{id}")
    @Operation(operationId = "get_api_v1_movie_movies_id")
    public ResponseEntity<? extends ApiResponse<?>> get(
            @PathVariable long id, HttpServletRequest request) {
        return service.get(RESOURCE, id, request);
    }

    @PostMapping
    @Operation(operationId = "post_api_v1_movie_movies")
    public ResponseEntity<? extends ApiResponse<?>> create(
            @RequestBody(required = false) ResourceRequest body, HttpServletRequest request) {
        return service.save(RESOURCE, 0, body, request);
    }

    @PutMapping("/{id}")
    @Operation(operationId = "put_api_v1_movie_movies_id")
    public ResponseEntity<? extends ApiResponse<?>> put(
            @PathVariable long id,
            @RequestBody(required = false) ResourceRequest body,
            HttpServletRequest request) {
        return service.save(RESOURCE, id, body, request);
    }

    @PatchMapping("/{id}")
    @Operation(operationId = "patch_api_v1_movie_movies_id")
    public ResponseEntity<? extends ApiResponse<?>> patch(
            @PathVariable long id,
            @RequestBody(required = false) ResourceRequest body,
            HttpServletRequest request) {
        return service.save(RESOURCE, id, body, request);
    }

    @DeleteMapping("/{id}")
    @Operation(operationId = "delete_api_v1_movie_movies_id")
    public ResponseEntity<? extends ApiResponse<?>> delete(
            @PathVariable long id, HttpServletRequest request) {
        return service.delete(RESOURCE, id, request);
    }

    @GetMapping("/trending")
    @Operation(operationId = "get_api_v1_movie_movies_trending")
    public ResponseEntity<? extends ApiResponse<?>> trending(HttpServletRequest request) {
        return moviesService.list("/trending", request);
    }

    @GetMapping("/popular")
    @Operation(operationId = "get_api_v1_movie_movies_popular")
    public ResponseEntity<? extends ApiResponse<?>> popular(HttpServletRequest request) {
        return moviesService.list("/popular", request);
    }

    @GetMapping("/latest")
    @Operation(operationId = "get_api_v1_movie_movies_latest")
    public ResponseEntity<? extends ApiResponse<?>> latest(HttpServletRequest request) {
        return moviesService.list("/latest", request);
    }

    @GetMapping("/featured")
    @Operation(operationId = "get_api_v1_movie_movies_featured")
    public ResponseEntity<? extends ApiResponse<?>> featured(HttpServletRequest request) {
        return moviesService.list("/featured", request);
    }

    @GetMapping("/top-rated")
    @Operation(operationId = "get_api_v1_movie_movies_top_rated")
    public ResponseEntity<? extends ApiResponse<?>> topRated(HttpServletRequest request) {
        return moviesService.list("/top-rated", request);
    }

    @GetMapping("/{id}/related")
    @Operation(operationId = "get_api_v1_movie_movies_id_related")
    public ResponseEntity<? extends ApiResponse<?>> related(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "related", id, request);
    }

    @GetMapping("/{id}/reviews")
    @Operation(operationId = "get_api_v1_movie_movies_id_reviews")
    public ResponseEntity<? extends ApiResponse<?>> reviews(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "reviews", id, request);
    }

    @GetMapping("/{id}/comments")
    @Operation(operationId = "get_api_v1_movie_movies_id_comments")
    public ResponseEntity<? extends ApiResponse<?>> comments(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "comments", id, request);
    }

    @GetMapping("/{id}/ratings")
    @Operation(operationId = "get_api_v1_movie_movies_id_ratings")
    public ResponseEntity<? extends ApiResponse<?>> ratings(
            @PathVariable long id, HttpServletRequest request) {
        return relationsService.list(RESOURCE, "ratings", id, request);
    }

    @GetMapping({"/{id}/stream", "/{id}/trailer"})
    public ResponseEntity<?> video(@PathVariable long id, HttpServletRequest request) {
        return mediaService.video(id, request);
    }
}

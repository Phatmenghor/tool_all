package com.shadowtools.free.features.movie.controller;

import com.shadowtools.free.features.sandbox.service.DashboardService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.MOVIE_DASHBOARD)
@RequiredArgsConstructor
public class MovieDashboardController {
    private final DashboardService service;

    @GetMapping("/summary")
    @Operation(operationId = "get_api_v1_movie_dashboard_summary")
    public ResponseEntity<? extends ApiResponse<?>> summary(HttpServletRequest request) {
        return service.execute("movie", "summary", request);
    }

    @GetMapping("/views")
    @Operation(operationId = "get_api_v1_movie_dashboard_views")
    public ResponseEntity<? extends ApiResponse<?>> views(HttpServletRequest request) {
        return service.execute("movie", "views", request);
    }

    @GetMapping("/top-movies")
    @Operation(operationId = "get_api_v1_movie_dashboard_top_movies")
    public ResponseEntity<? extends ApiResponse<?>> topMovies(HttpServletRequest request) {
        return service.execute("movie", "top-movies", request);
    }

    @GetMapping("/top-genres")
    @Operation(operationId = "get_api_v1_movie_dashboard_top_genres")
    public ResponseEntity<? extends ApiResponse<?>> topGenres(HttpServletRequest request) {
        return service.execute("movie", "top-genres", request);
    }

    @GetMapping("/recent-movies")
    @Operation(operationId = "get_api_v1_movie_dashboard_recent_movies")
    public ResponseEntity<? extends ApiResponse<?>> recentMovies(HttpServletRequest request) {
        return service.execute("movie", "recent-movies", request);
    }

    @GetMapping("/top-rated")
    @Operation(operationId = "get_api_v1_movie_dashboard_top_rated")
    public ResponseEntity<? extends ApiResponse<?>> topRated(HttpServletRequest request) {
        return service.execute("movie", "top-rated", request);
    }
}

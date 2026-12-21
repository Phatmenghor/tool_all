package com.shadowtools.free.features.movie.watch.controller;

import com.shadowtools.free.features.movie.watch.service.impl.WatchHistoryService;
import com.shadowtools.free.shared.dto.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/movie/continue-watching")
@RequiredArgsConstructor
public class ContinueWatchingController {
    private final WatchHistoryService service;

    @GetMapping
    @Operation(operationId = "get_api_v1_movie_continue_watching")
    public ResponseEntity<? extends ApiResponse<?>> list(HttpServletRequest request) {
        return service.execute(request);
    }
}

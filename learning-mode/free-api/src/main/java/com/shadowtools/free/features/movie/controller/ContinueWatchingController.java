package com.shadowtools.free.features.movie.controller;

import java.util.List;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.movie.service.WatchHistoryService;
import com.shadowtools.free.shared.constant.ApiPaths;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.MOVIE_CONTINUE_WATCHING)
@RequiredArgsConstructor
public class ContinueWatchingController {
    private final WatchHistoryService service;

    @GetMapping
    public ResponseEntity<ApiResponse<List<ObjectNode>>> list(HttpServletRequest request) {
        return ApiResponse.ok(service.continueWatching(request), 200, "Watch history retrieved successfully");
    }
}

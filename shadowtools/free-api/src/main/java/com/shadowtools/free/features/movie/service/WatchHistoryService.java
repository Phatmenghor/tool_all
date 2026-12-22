package com.shadowtools.free.features.movie.service;

import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of WatchHistoryService; see WatchHistoryServiceImpl. */
public interface WatchHistoryService {

    ResponseEntity<? extends ApiResponse<?>> execute(HttpServletRequest request);
}

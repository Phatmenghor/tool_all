package com.shadowtools.free.features.movie.service;

import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of MovieDiscoveryService; see MovieDiscoveryServiceImpl. */
public interface MovieDiscoveryService {

    ResponseEntity<? extends ApiResponse<?>> list(String tail, HttpServletRequest request);
}

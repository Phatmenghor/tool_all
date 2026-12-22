package com.shadowtools.free.features.sandbox.service;

import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of ResourceRelationService; see ResourceRelationServiceImpl. */
public interface ResourceRelationService {

    ResponseEntity<? extends ApiResponse<?>> list(String base, String child, long id, HttpServletRequest request);
}

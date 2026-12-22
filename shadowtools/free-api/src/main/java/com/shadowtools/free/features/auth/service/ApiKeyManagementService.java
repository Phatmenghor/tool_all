package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of ApiKeyManagementService; see ApiKeyManagementServiceImpl. */
public interface ApiKeyManagementService {

    ResponseEntity<? extends ApiResponse<?>> execute(String path, long id, ObjectNode input, HttpServletRequest request);
}

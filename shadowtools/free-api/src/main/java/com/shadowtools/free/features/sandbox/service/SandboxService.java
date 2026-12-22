package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of SandboxService; see SandboxServiceImpl. */
public interface SandboxService {

    ResponseEntity<? extends ApiResponse<?>> execute(String path, ObjectNode input, HttpServletRequest request);
}

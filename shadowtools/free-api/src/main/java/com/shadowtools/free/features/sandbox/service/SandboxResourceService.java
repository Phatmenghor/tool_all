package com.shadowtools.free.features.sandbox.service;

import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of SandboxResourceService; see SandboxResourceServiceImpl. */
public interface SandboxResourceService {

    ResponseEntity<? extends ApiResponse<?>> list(String resource, boolean all, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> get(String resource, long id, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> save(String resource, long id, ResourceRequest input, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> delete(String resource, long id, HttpServletRequest request);
}

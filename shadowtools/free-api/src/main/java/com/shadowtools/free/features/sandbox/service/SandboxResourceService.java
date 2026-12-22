package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.dto.request.ResourceRequest;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.features.sandbox.service.AbstractCrudService;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import com.shadowtools.free.shared.specification.ResourceSpecification;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of SandboxResourceService; see SandboxResourceServiceImpl. */
public interface SandboxResourceService {

    ResponseEntity<? extends ApiResponse<?>> list(String resource, boolean all, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> get(String resource, long id, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> save(String resource, long id, ResourceRequest input, HttpServletRequest request);

    ResponseEntity<? extends ApiResponse<?>> delete(String resource, long id, HttpServletRequest request);
}

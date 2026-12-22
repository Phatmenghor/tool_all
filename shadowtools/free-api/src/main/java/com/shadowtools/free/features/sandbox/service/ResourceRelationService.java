package com.shadowtools.free.features.sandbox.service;

import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of ResourceRelationService; see ResourceRelationServiceImpl. */
public interface ResourceRelationService {

    ResponseEntity<? extends ApiResponse<?>> list(String base, String child, long id, HttpServletRequest request);
}

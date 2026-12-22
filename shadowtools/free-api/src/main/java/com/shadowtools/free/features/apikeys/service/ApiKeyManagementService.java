package com.shadowtools.free.features.apikeys.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.component.AccountBridge;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;

/** Contract of ApiKeyManagementService; see ApiKeyManagementServiceImpl. */
public interface ApiKeyManagementService {

    ResponseEntity<? extends ApiResponse<?>> execute(String path, long id, ObjectNode input, HttpServletRequest request);
}

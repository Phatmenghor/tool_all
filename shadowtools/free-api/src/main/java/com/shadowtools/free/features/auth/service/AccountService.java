package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Contract of AccountService; see AccountServiceImpl. */
public interface AccountService {

    ResponseEntity<? extends ApiResponse<?>> execute(String path, ObjectNode input, HttpServletRequest request);
}

package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.dto.ApiResponse;
import org.springframework.http.ResponseEntity;

/** Contract of AuthenticationService; see AuthenticationServiceImpl. */
public interface AuthenticationService {

    void password(long box, long user, String value);

    void clear(long box, long user);

    ObjectNode current(long box, String header, ResourceRepository api);

    /** Dispatches one auth route for the sandbox identified by {@code box}. */
    ResponseEntity<? extends ApiResponse<?>> handle(ResourceRepository api, long box, String path, String header, ObjectNode body, int limit);
}

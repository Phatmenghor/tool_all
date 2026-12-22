package com.shadowtools.free.features.movie.movies.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Comparator;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of MovieDiscoveryService; see MovieDiscoveryServiceImpl. */
public interface MovieDiscoveryService {

    ResponseEntity<? extends ApiResponse<?>> list(String tail, HttpServletRequest request);
}

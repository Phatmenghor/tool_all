package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.apikeys.service.ApiKeyService;
import com.shadowtools.free.features.auth.dto.response.PasswordResetResponse;
import com.shadowtools.free.features.auth.dto.response.TokenResponse;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.dto.ApiResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Contract of AuthenticationService; see AuthenticationServiceImpl. */
public interface AuthenticationService {

    void password(long box, long user, String value);

    void clear(long box, long user);

    ObjectNode current(long box, String header, ResourceRepository api);

    /** Dispatches one auth route for the sandbox identified by {@code box}. */
    ResponseEntity<? extends ApiResponse<?>> handle(ResourceRepository api, long box, String path, String header, ObjectNode body, int limit);
}

package com.shadowtools.free.features.apikeys.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.middleware.files.component.ResourceStorageClient;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;
import static com.shadowtools.free.shared.specification.ResourceSpecification.list;
import com.shadowtools.free.features.apikeys.service.impl.ApiKeyServiceImpl;

/** Contract of ApiKeyService; see ApiKeyServiceImpl. */
public interface ApiKeyService {

    /** Milliseconds in one day. */
    long DAY = 86400000;

    /** One-way hash used to store and look up API keys and rate-limit counters. */
    static String hash(String raw) {
        return ApiKeyServiceImpl.hash(raw);
    }


    String secret();

    long authenticate(String key, boolean guest);

    ObjectNode details(long id);

    void reset(long id);

    long expiry(ObjectNode b, long start, int max);

    /** Handles every owner-facing api-keys route; {@code path} is the OpenAPI route template. */
    ResponseEntity<? extends ApiResponse<?>> manage(String owner, String path, long id, String method, ObjectNode b, HttpServletRequest r, int maxDays, int maxKeys);

    void cleanup();
}

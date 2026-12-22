package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import com.shadowtools.free.features.auth.service.impl.ApiKeyServiceImpl;

/** Contract of ApiKeyService; see ApiKeyServiceImpl. */
public interface ApiKeyService {

    /** Storage and retention figures of one sandbox. */
    ObjectNode usage(long id);

    /** Request statistics of one sandbox: totals, status split, daily counts, top routes. */
    ObjectNode statistics(long id);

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

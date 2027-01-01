package com.shadowtools.free.features.auth.service;

import com.shadowtools.free.features.auth.dto.filter.ApiKeyFilterRequest;
import com.shadowtools.free.features.auth.dto.request.CreateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.request.UpdateApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import java.util.List;

/** Creates and manages personal API keys and answers which sandbox a key opens. */
public interface ApiKeyService {

    // ----- owner-facing: every call is limited to the signed-in owner's own keys

    List<ApiKeyResponse> list(String owner, ApiKeyFilterRequest filter);

    ApiKeyResponse get(String owner, long id);

    /** Creates a key; the answer carries the secret, which is never shown again. */
    ApiKeyResponse create(String owner, CreateApiKeyRequest request);

    /** PUT (replace = true, a name is required) and PATCH (replace = false). */
    ApiKeyResponse update(String owner, long id, UpdateApiKeyRequest request, boolean replace);

    ApiKeyResponse extend(String owner, long id, ExtendApiKeyRequest request);

    /** Replaces the secret; the old one stops working at once and the sandbox data is kept. */
    ApiKeyResponse regenerate(String owner, long id);

    /** Enables, disables or revokes the key. */
    ApiKeyResponse changeState(String owner, long id, ApiKeyState state);

    /** Clears the sandbox's personal data but keeps the key. */
    ApiKeyResponse reset(String owner, long id);

    void delete(String owner, long id);

    ApiKeyUsageResponse usage(String owner, long id);

    ApiKeyStatisticsResponse statistics(String owner, long id);

    // ----- sandbox-level: used once a request already carries a key

    /** Checks a presented key and returns its sandbox id; guests (no key) get 0 when allowed. */
    long authenticate(String key, boolean guest);

    /** The one sandbox every E-commerce and Movie call without a key works in. */
    long sharedSandbox();

    ApiKeyResponse describe(long id);

    ApiKeyUsageResponse usageOf(long id);

    ApiKeyStatisticsResponse statisticsOf(long id);

    /** Moves the sandbox expiry later (POST /sandbox/extend). */
    ApiKeyResponse extendBox(long id, ExtendApiKeyRequest request);

    /** Clears the sandbox's personal data (POST /sandbox/reset). */
    void wipe(long id);

    /** Removes the data of every sandbox whose retention has run out. */
    void cleanup();
}

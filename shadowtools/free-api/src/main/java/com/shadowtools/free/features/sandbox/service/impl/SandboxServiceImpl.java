package com.shadowtools.free.features.sandbox.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.auth.service.ApiKeyService;
import com.shadowtools.free.features.sandbox.dto.request.RestoreRecordRequest;
import com.shadowtools.free.features.sandbox.dto.response.SandboxExportResponse;
import com.shadowtools.free.features.sandbox.mapper.SandboxMapper;
import com.shadowtools.free.features.sandbox.repository.SandboxDataRepository;
import com.shadowtools.free.features.sandbox.repository.SeedRepository;
import com.shadowtools.free.features.sandbox.service.SandboxService;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Sandbox-wide operations for the caller's own API key. */
@Service
@Transactional
@RequiredArgsConstructor
public class SandboxServiceImpl implements SandboxService {

    private final ApiKeyService keys;
    private final SandboxAccess access;
    private final SandboxDataRepository data;
    private final SeedRepository samples;
    private final SandboxMapper mapper;

    /** The sandbox of the request's key (a key is required). */
    private long box(HttpServletRequest request) {
        return access.authorize(request, access.policy(false), "sandbox", "");
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyResponse describe(HttpServletRequest request) {
        return keys.describe(box(request));
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyUsageResponse usage(HttpServletRequest request) {
        return keys.usageOf(box(request));
    }

    @Override
    @Transactional(readOnly = true)
    public ApiKeyStatisticsResponse statistics(HttpServletRequest request) {
        return keys.statisticsOf(box(request));
    }

    @Override
    public ApiKeyResponse reset(HttpServletRequest request, String module) {
        long box = box(request);

        // Everything, or only the edits of one module
        if (module == null) {
            keys.wipe(box);
        } else {
            data.deleteEdits(box, module + "/%");
        }

        return keys.describe(box);
    }

    @Override
    public ApiKeyResponse extend(HttpServletRequest request, ExtendApiKeyRequest body) {
        return keys.extendBox(box(request), body == null ? new ExtendApiKeyRequest() : body);
    }

    @Override
    public ObjectNode restore(HttpServletRequest request, RestoreRecordRequest body) {
        long box = box(request);

        // Only a default record can be restored
        require(samples.resources().contains(body.getResource()), 404, ErrorCode.NOT_FOUND);
        ObjectNode original = samples.rows(body.getResource()).get(body.getId());
        require(original != null, 404, ErrorCode.NOT_FOUND);
        data.restore(box, body.getResource(), body.getId());

        return original;
    }

    @Override
    @Transactional(readOnly = true)
    public SandboxExportResponse export(HttpServletRequest request) {
        long box = box(request);

        return SandboxExportResponse.builder()
                .sandbox(keys.describe(box))
                .records(data.allEdits(box).stream().map(mapper::toExported).toList())
                .build();
    }
}

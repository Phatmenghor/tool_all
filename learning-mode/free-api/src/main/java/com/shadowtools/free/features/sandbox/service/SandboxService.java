package com.shadowtools.free.features.sandbox.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.dto.request.ExtendApiKeyRequest;
import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyStatisticsResponse;
import com.shadowtools.free.features.auth.dto.response.ApiKeyUsageResponse;
import com.shadowtools.free.features.sandbox.dto.request.RestoreRecordRequest;
import com.shadowtools.free.features.sandbox.dto.response.SandboxExportResponse;
import jakarta.servlet.http.HttpServletRequest;

/** Operations on the caller's own sandbox: show, usage, statistics, reset, extend, restore and export. */
public interface SandboxService {

    ApiKeyResponse describe(HttpServletRequest request);

    ApiKeyUsageResponse usage(HttpServletRequest request);

    ApiKeyStatisticsResponse statistics(HttpServletRequest request);

    /** Clears all personal data, or only the data of one module ("ecommerce" or "movie") when given. */
    ApiKeyResponse reset(HttpServletRequest request, String module);

    ApiKeyResponse extend(HttpServletRequest request, ExtendApiKeyRequest body);

    /** Brings one default record back to how it was; returns the default record. */
    ObjectNode restore(HttpServletRequest request, RestoreRecordRequest body);

    SandboxExportResponse export(HttpServletRequest request);
}

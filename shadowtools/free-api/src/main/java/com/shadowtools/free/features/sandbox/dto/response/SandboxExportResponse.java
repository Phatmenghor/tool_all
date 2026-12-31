package com.shadowtools.free.features.sandbox.dto.response;

import com.shadowtools.free.features.auth.dto.response.ApiKeyResponse;
import java.util.List;
import lombok.Builder;
import lombok.Value;

/** Everything personal in a sandbox: the key and every change it made. */
@Value
@Builder
public class SandboxExportResponse {
    ApiKeyResponse sandbox;
    List<ExportedRecord> records;
}

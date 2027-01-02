package com.shadowtools.features.platform.health.dto.response;

import java.time.Instant;
import java.util.List;

/** GET /admin/dashboard/health. Carries states and sizes only: no addresses and no error text. */
public record SystemHealthResponse(
        Instant checkedAt,
        long uptimeSeconds,
        List<Service> services,
        Capacity memory,
        Capacity disk) {

    /** {@code status} is UP or DOWN. */
    public record Service(String key, String status, long latencyMs) {}

    /** Bytes in use out of the total; {@code disk} is null when it cannot be read. */
    public record Capacity(long usedBytes, long totalBytes) {}
}

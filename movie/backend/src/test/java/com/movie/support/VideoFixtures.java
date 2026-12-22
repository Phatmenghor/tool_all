package com.movie.support;

import com.movie.features.video.repository.VideoQueries;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Fixtures for native provider rows from {@link VideoQueries}. */
public final class VideoFixtures {
    private VideoFixtures() {}

    public static Map<String, Object> provider(UUID id, String code, String configuration) {
        var row = new HashMap<String, Object>();
        row.put("id", id);
        row.put("provider_code", code);
        row.put("display_name", code.charAt(0) + code.substring(1).toLowerCase());
        row.put("status", "ACTIVE");
        row.put("priority", 10);
        row.put("configuration", configuration);
        row.put("manual_upload_enabled", true);
        row.put("auto_upload_available", false);
        row.put("connection_status", "UNKNOWN");
        row.put("last_verified_at", null);
        row.put("health_status", "UNKNOWN");
        row.put("failure_count", 0L);
        row.put("last_error_code", null);
        row.put("last_checked_at", null);
        return row;
    }
}

package com.movie.support;

import com.movie.features.video.repository.VideoQueries;

import java.util.HashMap;
import java.util.Map;

/** Row maps shaped like the native SQL results of {@link VideoQueries}. */
public final class VideoFixtures {
    private VideoFixtures() {}

    public static Map<String, Object> provider(long id, String code, String configuration) {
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

    public static Map<String, Object> source(long id, long movie, String provider) {
        var row = new HashMap<String, Object>();
        row.put("id", id);
        row.put("movie_id", movie);
        row.put("provider", provider);
        row.put("provider_id", 1L);
        row.put("external_video_id", "x8abcde");
        row.put("source_url", "https://www.dailymotion.com/video/x8abcde");
        row.put("embed_url", "https://www.dailymotion.com/embed/video/x8abcde");
        row.put("display_name", "Main");
        row.put("priority", 10);
        row.put("enabled", true);
        row.put("status", "UNVERIFIED");
        row.put("duration_seconds", null);
        row.put("last_checked_at", null);
        row.put("last_success_at", null);
        return row;
    }
}

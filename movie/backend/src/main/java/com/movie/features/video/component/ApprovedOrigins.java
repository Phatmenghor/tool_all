package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.ALLOWED_ORIGINS;
import static com.movie.shared.constant.VideoConstants.MAX_ORIGINS;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.middleware.providers.component.VideoUrls;
import com.movie.features.video.repository.VideoQueries;

import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The PeerTube origins that may be contacted: configured ones plus those saved by an admin. */
@Slf4j
@Component
public class ApprovedOrigins {
    private static final String SEPARATOR = ",";

    private final VideoQueries queries;
    private final ObjectMapper json;
    private final String configured;

    /** Remembers the configured instance and extra origins. */
    public ApprovedOrigins(
            VideoQueries queries, VideoIntegrationProperties properties, ObjectMapper json) {
        this.queries = queries;
        this.json = json;
        var peertube = properties.getPeertube();
        this.configured = peertube.getInstanceUrl() + SEPARATOR + peertube.getAllowedOrigins();
    }

    /** Normalised, de-duplicated origins; invalid saved values are skipped and logged. */
    public Set<String> all() {
        var origins = new LinkedHashSet<String>();
        for (String value : (configured + SEPARATOR + queries.approvedOrigins()).split(SEPARATOR)) {
            if (value.isBlank()) continue;
            try {
                origins.add(VideoUrls.normalizeOrigin(value));
            } catch (RuntimeException invalid) {
                log.warn("Ignoring an invalid approved origin");
            }
        }
        return origins;
    }

    /** Normalizes and serializes an optional replacement for saved PeerTube origins. */
    public String configuration(List<String> requested) {
        if (requested == null) return null;
        if (requested.size() > MAX_ORIGINS)
            throw ApiException.badRequest("At most %d approved origins".formatted(MAX_ORIGINS));

        var normalized = new LinkedHashSet<String>();
        for (String origin : requested) {
            try {
                normalized.add(VideoUrls.normalizeOrigin(origin));
            } catch (ApiException invalid) {
                throw ApiException.badRequest(invalid.getReason());
            }
        }
        try {
            return json.writeValueAsString(Map.of(ALLOWED_ORIGINS, normalized));
        } catch (IOException exception) {
            throw ApiException.badRequest("Invalid origins");
        }
    }
}

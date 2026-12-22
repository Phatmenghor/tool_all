package com.movie.features.video.dto.response;

import com.movie.shared.enums.EntityStatus;

import lombok.Value;

import java.time.Instant;
import java.util.UUID;

@Value
public class ProviderHealthResponse {
    UUID provider_id;
    String provider_code;
    EntityStatus status;
    String health_status;
    long failure_count;
    String last_error_code;
    Instant last_checked_at;
    long movies;
}

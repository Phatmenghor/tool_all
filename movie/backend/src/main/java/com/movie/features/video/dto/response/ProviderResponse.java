package com.movie.features.video.dto.response;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.movie.shared.enums.EntityStatus;

import lombok.Value;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
@Value
public class ProviderResponse {
    UUID id;
    String provider_code;
    String display_name;
    EntityStatus status;
    int priority;
    boolean manual_upload_enabled;
    boolean auto_upload_available;
    String connection_status;
    Instant last_verified_at;
    String health_status;
    long failure_count;
    String last_error_code;
    Instant last_checked_at;
    boolean account_configured;
    Long upload_quota;
    Integer config_keys;
    List<String> allowed_origins;
    Capabilities capabilities;
}

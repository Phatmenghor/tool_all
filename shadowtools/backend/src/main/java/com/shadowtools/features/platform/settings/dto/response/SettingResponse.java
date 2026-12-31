package com.shadowtools.features.platform.settings.dto.response;

import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** A site setting and its metadata. */
@Value
public class SettingResponse {

    UUID id;
    String key;
    String value;
    String description;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;
}

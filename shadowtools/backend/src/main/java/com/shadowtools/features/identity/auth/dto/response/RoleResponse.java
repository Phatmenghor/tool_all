package com.shadowtools.features.identity.auth.dto.response;

import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** Role identity, display details and permissions returned by the API. */
@Value
public class RoleResponse {

    UUID id;
    String code;
    String name;
    String description;
    long userCount;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;
}

package com.shadowtools.features.auth.dto.response;

import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
public class UserResponse {
    private UUID id;
    private String email;
    private String displayName;
    private String avatarUrl;
    private Role role;
    private Status status;
    private LocalDateTime lastLoginAt;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private com.shadowtools.enums.user.Plan plan;
}

package com.shadowtools.features.auth.dto.response;

import com.shadowtools.enums.common.Status;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
public class UserResponse {
    private UUID id;
    private String email;
    private String displayName;
    private String avatarUrl;
    private String coverUrl;
    private String description;
    private String phoneNumber;
    private String location;
    private String website;
    private String jobTitle;
    private java.time.LocalDate birthDate;
    private String role;
    private String roleName;
    private boolean adminAccess;
    private Status status;
    private LocalDateTime lastLoginAt;
    private String authProvider;
    private boolean emailVerified;
    private boolean hasPassword;
    private boolean googleLinked;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String createdBy;
    private String updatedBy;
}

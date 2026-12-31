package com.shadowtools.features.identity.auth.dto.response;

import com.shadowtools.enums.AuthProvider;
import com.shadowtools.enums.Status;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Data;

/** Account profile and role information returned by the API. */
@Data
public class UserResponse {

    private UUID id;
    private String email;
    private String fullName;
    private String avatarUrl;
    private String coverUrl;
    private String description;
    private String phoneNumber;
    private String location;
    private String website;
    private String jobTitle;
    private LocalDate birthDate;
    private String role;
    private String roleName;
    private boolean adminAccess;
    private Status status;
    private LocalDateTime lastLoginAt;
    private AuthProvider authProvider;
    private boolean emailVerified;
    private boolean hasPassword;
    private boolean googleLinked;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String createdBy;
    private String updatedBy;
}

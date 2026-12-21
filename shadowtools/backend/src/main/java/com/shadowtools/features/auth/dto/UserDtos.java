package com.shadowtools.features.auth.dto;

import jakarta.validation.constraints.Pattern;
import com.shadowtools.enums.AuthProvider;
import com.shadowtools.enums.Status;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.Value;

/** Request and response types for profile and administrator account operations. */
public final class UserDtos {
    private UserDtos() {}

    // ── Requests ──

    /** Account information supplied by an administrator creating a user. */
    @Data
    public static class UserCreateRequest {
        @NotBlank
        @Email
        @Size(max = 255)
        private String email;

        @NotBlank
        @Size(max = 120)
        private String displayName;

        @NotBlank
        @Size(min = 8, max = 100)
        private String password;

        @NotBlank private String role;

        @jakarta.validation.constraints.Size(max = 500)
        private String description;

        @jakarta.validation.constraints.Size(max = 120)
        private String jobTitle;

        @jakarta.validation.constraints.Size(max = 120)
        private String location;

        @jakarta.validation.constraints.Size(max = 30)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^[+0-9 ()-]{5,30}$",
                message = "Enter a valid phone number")
        private String phoneNumber;

        @jakarta.validation.constraints.Size(max = 255)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^https?://\\S+$",
                message = "Website must start with http:// or https://")
        private String website;

        @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
    }

    /** Editable fields supplied by an administrator updating a user. */
    @Data
    public static class UserUpdateRequest {
        @Size(max = 120)
        private String displayName;

        private String role;
        private Status status;

        @Size(max = 1000)
        private String avatarUrl;

        @jakarta.validation.constraints.Size(max = 500)
        private String description;

        @jakarta.validation.constraints.Size(max = 120)
        private String jobTitle;

        @jakarta.validation.constraints.Size(max = 120)
        private String location;

        @jakarta.validation.constraints.Size(max = 30)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^[+0-9 ()-]{5,30}$",
                message = "Enter a valid phone number")
        private String phoneNumber;

        @jakarta.validation.constraints.Size(max = 255)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^https?://\\S+$",
                message = "Website must start with http:// or https://")
        private String website;

        @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
    }

    /** Editable fields accepted from the signed-in account owner. */
    @Data
    public static class ProfileUpdateRequest {
        @Size(max = 120)
        private String displayName;

        @Size(max = 1000)
        private String avatarUrl;

        @Size(max = 1000)
        private String coverUrl;

        @Size(max = 500)
        private String description;

        @Size(max = 30)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^[+0-9 ()-]{5,30}$",
                message = "Enter a valid phone number")
        private String phoneNumber;

        @Size(max = 120)
        private String location;

        @Size(max = 255)
        @jakarta.validation.constraints.Pattern(
                regexp = "^$|^https?://\\S+$",
                message = "Website must start with http:// or https://")
        private String website;

        @Size(max = 120)
        private String jobTitle;

        @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
    }

    /** Credentials required to change the signed-in user's password. */
    @Data
    public static class PasswordChangeRequest {
        /**
         * Required only when the account already has a password (Google-only accounts set their
         * first one without it).
         */
        private String currentPassword;

        @NotBlank
        @Size(min = 8, max = 100)
        private String newPassword;
    }

    // ── Filters (list / search / query) ──

    /** Filters and pagination for the administrator user list. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class UserFilterRequest extends BaseFilterRequest {
        @Size(max = 40)
        @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
        private String role;

        private Status status;

        /** Optional sign-in method filter: LOCAL, GOOGLE or BOTH. */
        private AuthProvider authProvider;
    }

    // ── Responses ──

    /** Account profile and role information returned by the API. */
    @Data
    public static class UserResponse {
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
        private AuthProvider authProvider;
        private boolean emailVerified;
        private boolean hasPassword;
        private boolean googleLinked;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
        private String createdBy;
        private String updatedBy;
    }

    /** Admin reset result: the default password the user can now sign in with. */
    @Value
    public static class ResetPasswordResponse {
        String defaultPassword;
    }
}

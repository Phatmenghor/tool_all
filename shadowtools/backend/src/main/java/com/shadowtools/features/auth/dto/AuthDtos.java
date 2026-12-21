package com.shadowtools.features.auth.dto;

import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class AuthDtos {
    private AuthDtos() {}

    // ── Requests ──

    @Data
    public static class LoginRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        private String email;

        @NotBlank(message = "Password is required")
        private String password;
    }

    @Data
    public static class RegisterRequest {
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 255)
        private String email;

        @NotBlank(message = "Display name is required")
        @Size(max = 120)
        private String displayName;

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 100, message = "Password must be 8-100 characters")
        private String password;
    }

    @Data
    public static class GoogleLoginRequest {
        /** The Google Identity Services credential (an RS256 ID token). */
        @NotBlank(message = "Google credential is required")
        @Size(max = 8000)
        private String idToken;
    }

    @Data
    public static class RefreshTokenRequest {
        @NotBlank(message = "Refresh token is required")
        private String refreshToken;
    }

    @Data
    public static class OtpSendRequest {
        @NotBlank(message = "Email is required") @Email(message = "Email must be valid") @Size(max = 255)
        private String email;

        @Pattern(regexp = "^[A-Za-z_]{3,30}$", message = "Purpose must be letters and underscores, e.g. REGISTER")
        private String purpose = "REGISTER";
    }

    @Data
    public static class OtpVerifyRequest {
        @NotBlank(message = "Email is required") @Email(message = "Email must be valid") @Size(max = 255)
        private String email;

        @NotBlank(message = "Code is required") @Pattern(regexp = "^\\d{6}$", message = "The code is 6 digits")
        private String code;

        @Pattern(regexp = "^[A-Za-z_]{3,30}$", message = "Purpose must be letters and underscores, e.g. REGISTER")
        private String purpose = "REGISTER";
    }

    // ── Responses ──

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoginResponse {
        private String accessToken;
        private String refreshToken;
        private String tokenType;
        private long expiresIn;
        private UserResponse user;
    }
}

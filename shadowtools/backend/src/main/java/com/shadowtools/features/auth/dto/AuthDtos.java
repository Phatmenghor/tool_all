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

/** Request and response types for sign-in, registration and email verification. */
public final class AuthDtos {

    private static final String EMAIL_REQUIRED = "Email is required";
    private static final String INVALID_EMAIL = "Email must be valid";
    private static final String PASSWORD_REQUIRED = "Password is required";
    private static final String PURPOSE_PATTERN = "^[A-Za-z_]{3,30}$";
    private static final String INVALID_PURPOSE =
            "Purpose must be letters and underscores, e.g. REGISTER";
    private static final String REGISTER_PURPOSE = "REGISTER";
    private static final int MAX_EMAIL_LENGTH = 255;
    private static final int MAX_DISPLAY_NAME_LENGTH = 120;
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_PASSWORD_LENGTH = 100;
    private static final int MAX_GOOGLE_TOKEN_LENGTH = 8000;

    private AuthDtos() {}

    // ── Requests ──

    /** Credentials submitted for password sign-in. */
    @Data
    public static class LoginRequest {
        @NotBlank(message = EMAIL_REQUIRED)
        @Email(message = INVALID_EMAIL)
        private String email;

        @NotBlank(message = PASSWORD_REQUIRED)
        private String password;
    }

    /** Account details submitted for public registration. */
    @Data
    public static class RegisterRequest {
        @NotBlank(message = EMAIL_REQUIRED)
        @Email(message = INVALID_EMAIL)
        @Size(max = MAX_EMAIL_LENGTH)
        private String email;

        @NotBlank(message = "Display name is required")
        @Size(max = MAX_DISPLAY_NAME_LENGTH)
        private String displayName;

        @NotBlank(message = PASSWORD_REQUIRED)
        @Size(
                min = MIN_PASSWORD_LENGTH,
                max = MAX_PASSWORD_LENGTH,
                message = "Password must be 8-100 characters")
        private String password;
    }

    /** A Google identity credential submitted for sign-in. */
    @Data
    public static class GoogleLoginRequest {
        /** The Google Identity Services credential (an RS256 ID token). */
        @NotBlank(message = "Google credential is required")
        @Size(max = MAX_GOOGLE_TOKEN_LENGTH)
        private String idToken;
    }

    /** The refresh credential used to renew or end a session. */
    @Data
    public static class RefreshTokenRequest {
        @NotBlank(message = "Refresh token is required")
        private String refreshToken;
    }

    /** The recipient and purpose for an email verification code. */
    @Data
    public static class OtpSendRequest {
        @NotBlank(message = EMAIL_REQUIRED)
        @Email(message = INVALID_EMAIL)
        @Size(max = MAX_EMAIL_LENGTH)
        private String email;

        @Pattern(regexp = PURPOSE_PATTERN, message = INVALID_PURPOSE)
        private String purpose = REGISTER_PURPOSE;
    }

    /** The recipient, purpose and code submitted for verification. */
    @Data
    public static class OtpVerifyRequest {
        @NotBlank(message = EMAIL_REQUIRED)
        @Email(message = INVALID_EMAIL)
        @Size(max = MAX_EMAIL_LENGTH)
        private String email;

        @NotBlank(message = "Code is required")
        @Pattern(regexp = "^\\d{6}$", message = "The code is 6 digits")
        private String code;

        @Pattern(regexp = PURPOSE_PATTERN, message = INVALID_PURPOSE)
        private String purpose = REGISTER_PURPOSE;
    }

    // ── Responses ──

    /** Tokens and account details returned after successful sign-in. */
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

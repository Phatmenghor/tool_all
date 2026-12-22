package com.shadowtools.features.auth.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** The recipient and purpose for an email verification code. */
@Data
public class OtpSendRequest {

    @NotBlank(message = "Email is required")
    @Email(message = "Email must be valid")
    @Size(max = 255)
    private String email;

    @Pattern(
            regexp = "^[A-Za-z_]{3,30}$",
            message = "Purpose must be letters and underscores, e.g. REGISTER")
    private String purpose = "REGISTER";
}

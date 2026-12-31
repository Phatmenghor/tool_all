package com.shadowtools.features.identity.auth.dto.request;

import com.shadowtools.shared.validation.BcryptPassword;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Credentials required to change the signed-in user's password. */
@Data
public class PasswordChangeRequest {

    /**
     * Required only when the account already has a password (Google-only accounts set their first
     * one without it).
     */
    private String currentPassword;

    @NotBlank
    @Size(min = 8, max = 100)
    @BcryptPassword
    private String newPassword;
}

package com.shadowtools.free.features.auth.dto.request;

import lombok.Data;

/** Body of POST /auth/reset-password. */
@Data
public class ResetPasswordRequest {

    private String resetToken;

    private String newPassword;
}

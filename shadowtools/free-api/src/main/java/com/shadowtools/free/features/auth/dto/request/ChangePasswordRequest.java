package com.shadowtools.free.features.auth.dto.request;

import lombok.Data;

/** Body of POST /auth/change-password. */
@Data
public class ChangePasswordRequest {

    private String currentPassword;

    private String newPassword;
}

package com.shadowtools.free.features.auth.dto.request;

import lombok.Data;

/** Body of POST /auth/forgot-password. */
@Data
public class ForgotPasswordRequest {

    private String email;

    private String username;
}

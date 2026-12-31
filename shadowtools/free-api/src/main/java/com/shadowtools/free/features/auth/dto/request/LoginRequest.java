package com.shadowtools.free.features.auth.dto.request;

import lombok.Data;

/** Body of POST /auth/login. */
@Data
public class LoginRequest {

    /** Either the email or the username identifies the user. */
    private String email;

    private String username;

    private String password;
}

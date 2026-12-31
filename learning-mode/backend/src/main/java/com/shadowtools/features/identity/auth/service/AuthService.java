package com.shadowtools.features.identity.auth.service;

import com.shadowtools.features.identity.auth.dto.request.GoogleLoginRequest;
import com.shadowtools.features.identity.auth.dto.request.LoginRequest;
import com.shadowtools.features.identity.auth.dto.response.LoginResponse;
import com.shadowtools.features.identity.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.identity.auth.dto.request.RegisterRequest;
import com.shadowtools.features.identity.auth.dto.response.UserResponse;

/** Defines password and Google sign-in and session lifecycle operations. */
public interface AuthService {

    LoginResponse login(LoginRequest request);

    /** Signs in an existing account or provisions an account using a verified Google identity. */
    LoginResponse googleLogin(GoogleLoginRequest request);

    UserResponse register(RegisterRequest request);

    /** Renews the session using a valid refresh token. */
    LoginResponse refresh(RefreshTokenRequest request);

    /** Revokes the provided session tokens. */
    void logout();
}

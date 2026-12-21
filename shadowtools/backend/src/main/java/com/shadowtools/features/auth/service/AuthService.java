package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.AuthDtos.GoogleLoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.AuthDtos.RegisterRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.AuthDtos.*;

/** Defines password and Google sign-in and session lifecycle operations. */
public interface AuthService {

    LoginResponse login(LoginRequest request);

    /** Signs in an existing account or provisions an account using a verified Google identity. */
    LoginResponse googleLogin(GoogleLoginRequest request);

    UserResponse register(RegisterRequest request);

    /** Renews the session using a valid refresh token. */
    LoginResponse refresh(RefreshTokenRequest request);

    /** Revokes the provided session tokens. */
    void logout(String accessToken);
}

package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.request.*;
import com.shadowtools.features.auth.dto.response.LoginResponse;
import com.shadowtools.features.auth.dto.response.UserResponse;

public interface AuthService {
    LoginResponse login(LoginRequest request);
    LoginResponse googleLogin(GoogleLoginRequest request);
    UserResponse register(RegisterRequest request);
    LoginResponse refresh(RefreshTokenRequest request);
    void logout(String accessToken);
}

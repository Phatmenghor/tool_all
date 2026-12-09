package com.shadowtools.features.auth.service;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.dto.AuthDtos.GoogleLoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.AuthDtos.RegisterRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.GoogleTokenVerifier.GoogleIdentity;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.security.jwt.JWTGenerator;
import com.shadowtools.security.jwt.TokenBlacklistService;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.shadowtools.features.auth.dto.AuthDtos.*;
import java.time.LocalDateTime;
import java.util.UUID;

public interface AuthService {

    LoginResponse login(LoginRequest request);

    LoginResponse googleLogin(GoogleLoginRequest request);

    UserResponse register(RegisterRequest request);

    LoginResponse refresh(RefreshTokenRequest request);

    void logout(String accessToken);
}

package com.shadowtools.features.auth.service.impl;

import com.shadowtools.enums.common.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.dto.request.LoginRequest;
import com.shadowtools.features.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.request.RegisterRequest;
import com.shadowtools.features.auth.dto.response.LoginResponse;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.AuthService;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.security.jwt.JWTGenerator;
import com.shadowtools.security.jwt.TokenBlacklistService;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JWTGenerator jwtGenerator;
    private final TokenBlacklistService tokenBlacklistService;
    private final AuditLogService auditLogService;
    private final com.shadowtools.features.auth.service.RoleCatalog roleCatalog;
    private final com.shadowtools.features.subscription.service.PlanLimitService planLimitService;

    @Override
    public LoginResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCaseAndIsDeletedFalse(request.getEmail())
                .filter(u -> passwordEncoder.matches(request.getPassword(), u.getPassword()))
                .orElseThrow(() -> BusinessException.unauthorized("The email or password is incorrect.", "INVALID_CREDENTIALS"));
        if (user.getStatus() != Status.ACTIVE) {
            throw BusinessException.forbidden("Your account has been disabled. Please contact support.", "ACCOUNT_DISABLED");
        }
        boolean staff = roleCatalog.adminAccessOf(user.getRole());
        user.setLastLoginAt(LocalDateTime.now());
        userRepository.save(user);
        log.info("User logged in: id={}", user.getId());
        if (staff) {
            auditLogService.record(user.getEmail(), "LOGIN", "USER", user.getId().toString(), "Staff login");
        }
        return buildTokens(user);
    }

    @Override
    public UserResponse register(RegisterRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.getEmail())) {
            throw BusinessException.conflict("Email is already registered", "EMAIL_TAKEN");
        }
        User user = new User();
        user.setEmail(request.getEmail().toLowerCase());
        user.setDisplayName(request.getDisplayName());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(roleCatalog.defaultRoleCode()); // self-registration always gets the default role
        user.setPlan(planLimitService.defaultPlanCode());
        user.setStatus(Status.ACTIVE);
        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    public LoginResponse refresh(RefreshTokenRequest request) {
        Claims claims = jwtGenerator.parseClaimsQuietly(request.getRefreshToken())
                .filter(c -> JWTGenerator.TYPE_REFRESH.equals(c.get("type", String.class)))
                .orElseThrow(() -> BusinessException.unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN"));
        if (tokenBlacklistService.isBlacklisted(request.getRefreshToken())) {
            throw BusinessException.unauthorized("Refresh token has been revoked", "TOKEN_REVOKED");
        }
        User user = userRepository.findByIdAndIsDeletedFalse(UUID.fromString(claims.get("userId", String.class)))
                .filter(u -> u.getStatus() == Status.ACTIVE)
                .orElseThrow(() -> BusinessException.unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN"));
        return buildTokens(user);
    }

    @Override
    public void logout(String accessToken) {
        if (accessToken == null) return;
        jwtGenerator.parseClaimsQuietly(accessToken).ifPresent(c -> {
            long ttl = Math.max(1_000, c.getExpiration().getTime() - System.currentTimeMillis());
            tokenBlacklistService.blacklist(accessToken, ttl);
        });
    }

    private LoginResponse buildTokens(User user) {
        String id = user.getId().toString();
        return LoginResponse.builder()
                .accessToken(jwtGenerator.generateAccessToken(id, user.getEmail(), user.getRole()))
                .refreshToken(jwtGenerator.generateRefreshToken(id, user.getEmail(), user.getRole()))
                .tokenType("Bearer")
                .expiresIn(jwtGenerator.getAccessTokenTtlSeconds())
                .user(userMapper.toResponse(user))
                .build();
    }
}

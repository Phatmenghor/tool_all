package com.shadowtools.features.auth.service.impl;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.auth.dto.AuthDtos.*;
import com.shadowtools.features.auth.dto.AuthDtos.GoogleLoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginRequest;
import com.shadowtools.features.auth.dto.AuthDtos.LoginResponse;
import com.shadowtools.features.auth.dto.AuthDtos.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.AuthDtos.RegisterRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.AuthService;
import com.shadowtools.features.auth.service.GoogleTokenVerifier.GoogleIdentity;
import com.shadowtools.features.auth.service.GoogleTokenVerifier;
import com.shadowtools.security.jwt.JWTGenerator;
import com.shadowtools.security.jwt.TokenBlacklistService;
import io.jsonwebtoken.Claims;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Handles sign-in, registration and token lifecycle operations. */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class AuthServiceImpl implements AuthService {

    private static final int MAX_GOOGLE_AVATAR_LENGTH = 1000;
    private static final int MAX_DISPLAY_NAME_LENGTH = 120;
    private static final int PLACEHOLDER_PASSWORD_BYTES = 32;

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JWTGenerator jwtGenerator;
    private final TokenBlacklistService tokenBlacklistService;
    private final AuditLogService auditLogService;
    private final com.shadowtools.features.auth.service.RoleCatalog roleCatalog;
    private final GoogleTokenVerifier googleTokenVerifier;
    private static final java.security.SecureRandom RANDOM = new java.security.SecureRandom();

    @Override
    public LoginResponse login(LoginRequest request) {
        userRepository
                .findByEmailIgnoreCaseAndIsDeletedFalse(request.getEmail())
                .filter(u -> !u.isHasPassword())
                .ifPresent(
                        u -> {
                            throw BusinessException.unauthorized(
                                    "This account uses Google sign-in. Sign in with Google or set a"
                                            + " password in Account Settings.",
                                    "GOOGLE_ONLY_ACCOUNT");
                        });
        User user =
                userRepository
                        .findByEmailIgnoreCaseAndIsDeletedFalse(request.getEmail())
                        .filter(
                                u ->
                                        passwordEncoder.matches(
                                                request.getPassword(), u.getPassword()))
                        .orElseThrow(
                                () ->
                                        BusinessException.unauthorized(
                                                "The email or password is incorrect.",
                                                "INVALID_CREDENTIALS"));
        return completeLogin(user);
    }

    @Override
    public LoginResponse googleLogin(GoogleLoginRequest request) {
        GoogleIdentity g = googleTokenVerifier.verify(request.getIdToken());
        String email = g.getEmail().toLowerCase();

        User user = userRepository.findByGoogleSubAndIsDeletedFalse(g.getSub()).orElse(null);
        if (user == null) {
            user = userRepository.findByEmailIgnoreCaseAndIsDeletedFalse(email).orElse(null);
            if (user != null) {
                // Case A: an existing account (email + password) signs in with Google -> link it
                if (user.getGoogleSub() != null && !user.getGoogleSub().equals(g.getSub())) {
                    throw BusinessException.conflict(
                            "This email is linked to a different Google account.",
                            "GOOGLE_ACCOUNT_MISMATCH");
                }
                requireActive(user);
                user.setGoogleSub(g.getSub());
            } else if (userRepository.existsByEmailIgnoreCase(email)) {
                throw BusinessException.conflict(
                        "Email is already registered",
                        "EMAIL_TAKEN"); // a deleted account still owns the address
            } else {
                // Case C: brand-new Google user
                user = new User();
                user.setEmail(email);
                user.setDisplayName(googleDisplayName(g, email));
                user.setPassword(
                        passwordEncoder.encode(randomSecret())); // keeps NOT NULL; nobody knows it
                user.setHasPassword(false);
                user.setRole(roleCatalog.defaultRoleCode());
                user.setStatus(Status.ACTIVE);
                user.setGoogleSub(g.getSub());
            }
        } else {
            requireActive(user); // Case B: already linked
        }
        user.setEmailVerified(true);
        user.refreshAuthProvider();
        if ((user.getAvatarUrl() == null || user.getAvatarUrl().isBlank())
                && g.getPicture() != null
                && !g.getPicture().isBlank()) {
            user.setAvatarUrl(
                    g.getPicture().length() > MAX_GOOGLE_AVATAR_LENGTH ? null : g.getPicture());
        }
        return completeLogin(user);
    }

    private static void requireActive(User user) {
        if (user.getStatus() != Status.ACTIVE) {
            throw BusinessException.forbidden(
                    "Your account has been disabled. Please contact support.", "ACCOUNT_DISABLED");
        }
    }

    private static String googleDisplayName(GoogleIdentity g, String email) {
        String n =
                g.getName() == null || g.getName().isBlank()
                        ? email.substring(0, email.indexOf('@'))
                        : g.getName().trim();
        return n.length() > MAX_DISPLAY_NAME_LENGTH ? n.substring(0, MAX_DISPLAY_NAME_LENGTH) : n;
    }

    private static String randomSecret() {
        byte[] b = new byte[PLACEHOLDER_PASSWORD_BYTES];
        RANDOM.nextBytes(b);
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    /** Shared tail of every successful sign-in: status check, last login, staff audit, tokens. */
    private LoginResponse completeLogin(User user) {
        requireActive(user);
        boolean staff = roleCatalog.adminAccessOf(user.getRole());
        user.setLastLoginAt(LocalDateTime.now());
        user = userRepository.save(user);
        log.info("User logged in: id={}", user.getId());
        if (staff) {
            auditLogService.record(
                    user.getEmail(), "LOGIN", "USER", user.getId().toString(), "Staff login");
        }
        return buildTokens(user);
    }

    @Override
    public UserResponse register(RegisterRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.getEmail())) {
            boolean googleOnly =
                    userRepository
                            .findByEmailIgnoreCaseAndIsDeletedFalse(request.getEmail())
                            .map(u -> !u.isHasPassword())
                            .orElse(false);
            throw BusinessException.conflict(
                    googleOnly
                            ? "Email already registered - sign in with Google"
                            : "Email is already registered",
                    "EMAIL_TAKEN");
        }
        User user = new User();
        user.setEmail(request.getEmail().toLowerCase());
        user.setDisplayName(request.getDisplayName());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(
                roleCatalog.defaultRoleCode()); // self-registration always gets the default role
        user.setStatus(Status.ACTIVE);
        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    public LoginResponse refresh(RefreshTokenRequest request) {
        Claims claims =
                jwtGenerator
                        .parseClaimsQuietly(request.getRefreshToken())
                        .filter(c -> JWTGenerator.TYPE_REFRESH.equals(c.get("type", String.class)))
                        .orElseThrow(
                                () ->
                                        BusinessException.unauthorized(
                                                "Invalid refresh token", "INVALID_REFRESH_TOKEN"));
        if (tokenBlacklistService.isBlacklisted(request.getRefreshToken())) {
            throw BusinessException.unauthorized("Refresh token has been revoked", "TOKEN_REVOKED");
        }
        User user =
                userRepository
                        .findByIdAndIsDeletedFalse(
                                UUID.fromString(claims.get("userId", String.class)))
                        .filter(u -> u.getStatus() == Status.ACTIVE)
                        .orElseThrow(
                                () ->
                                        BusinessException.unauthorized(
                                                "Invalid refresh token", "INVALID_REFRESH_TOKEN"));
        return buildTokens(user);
    }

    @Override
    public void logout(String accessToken) {
        if (accessToken == null) return;
        jwtGenerator
                .parseClaimsQuietly(accessToken)
                .ifPresent(
                        c -> {
                            long ttl =
                                    Math.max(
                                            1_000,
                                            c.getExpiration().getTime()
                                                    - System.currentTimeMillis());
                            tokenBlacklistService.blacklist(accessToken, ttl);
                        });
    }

    private LoginResponse buildTokens(User user) {
        String id = user.getId().toString();
        return LoginResponse.builder()
                .accessToken(jwtGenerator.generateAccessToken(id, user.getEmail(), user.getRole()))
                .refreshToken(
                        jwtGenerator.generateRefreshToken(id, user.getEmail(), user.getRole()))
                .tokenType("Bearer")
                .expiresIn(jwtGenerator.getAccessTokenTtlSeconds())
                .user(userMapper.toResponse(user))
                .build();
    }
}

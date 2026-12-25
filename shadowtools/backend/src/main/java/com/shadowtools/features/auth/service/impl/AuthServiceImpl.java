package com.shadowtools.features.auth.service.impl;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.component.LoginLockout;
import com.shadowtools.features.auth.dto.request.GoogleLoginRequest;
import com.shadowtools.features.auth.dto.request.LoginRequest;
import com.shadowtools.features.auth.dto.response.LoginResponse;
import com.shadowtools.features.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.auth.dto.request.RegisterRequest;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.AuthService;
import com.shadowtools.features.middleware.google.service.GoogleTokenVerifier;
import com.shadowtools.features.middleware.google.service.GoogleTokenVerifier.GoogleIdentity;
import com.shadowtools.features.auth.component.RoleRegistry;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.security.jwt.JWTGenerator;
import com.shadowtools.security.jwt.TokenBlacklistService;
import com.shadowtools.shared.component.SecretGenerator;
import com.shadowtools.shared.constants.AuthConstants;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

/** Handles sign-in, registration and token lifecycle operations. */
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
    private final RoleRegistry roleRegistry;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final SecretGenerator secretGenerator;
    private final SecurityUtils securityUtils;
    private final LoginLockout loginLockout;

    @Override
    public LoginResponse login(LoginRequest request) {
        loginLockout.assertOpen(request.getEmail());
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
                                () -> {
                                    loginLockout.recordFailure(request.getEmail());
                                    return BusinessException.unauthorized(
                                            "The email or password is incorrect.",
                                            "INVALID_CREDENTIALS");
                                });
        loginLockout.clear(request.getEmail());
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
                user.setFullName(googleFullName(g, email));
                user.setPassword(
                        passwordEncoder.encode(
                                secretGenerator.randomUrlSafeSecret(
                                        AuthConstants.PLACEHOLDER_PASSWORD_BYTES))); // keeps NOT NULL; nobody knows it
                user.setHasPassword(false);
                user.setRole(roleRegistry.defaultRoleCode());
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
                    g.getPicture().length() > AuthConstants.MAX_GOOGLE_AVATAR_LENGTH
                            ? null
                            : g.getPicture());
        }
        return completeLogin(user);
    }

    private static void requireActive(User user) {
        if (user.getStatus() != Status.ACTIVE) {
            throw BusinessException.forbidden(
                    "Your account has been disabled. Please contact support.", "ACCOUNT_DISABLED");
        }
    }

    private static String googleFullName(GoogleIdentity g, String email) {
        String n =
                g.getName() == null || g.getName().isBlank()
                        ? email.substring(0, email.indexOf('@'))
                        : g.getName().trim();
        return n.length() > AuthConstants.MAX_FULL_NAME_LENGTH
                ? n.substring(0, AuthConstants.MAX_FULL_NAME_LENGTH)
                : n;
    }

    /** Shared tail of every successful sign-in: status check, last login, tokens. */
    private LoginResponse completeLogin(User user) {
        requireActive(user);
        user.setLastLoginAt(LocalDateTime.now());
        user = userRepository.save(user);
        log.info("User logged in: id={}", user.getId());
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
        User user = userMapper.toEntity(request);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(
                roleRegistry.defaultRoleCode()); // self-registration always gets the default role
        user.setStatus(Status.ACTIVE);
        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    public LoginResponse refresh(RefreshTokenRequest request) {
        Claims claims =
                jwtGenerator
                        .parseClaimsQuietly(request.getRefreshToken())
                        .filter(
                                c ->
                                        JWTGenerator.TYPE_REFRESH.equals(
                                                c.get(AuthConstants.CLAIM_TYPE, String.class)))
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
                                UUID.fromString(claims.get(AuthConstants.CLAIM_USER_ID, String.class)))
                        .filter(u -> u.getStatus() == Status.ACTIVE)
                        .orElseThrow(
                                () ->
                                        BusinessException.unauthorized(
                                                "Invalid refresh token", "INVALID_REFRESH_TOKEN"));
        return buildTokens(user);
    }

    @Override
    public void logout(String accessToken) {
        String token =
                accessToken != null && accessToken.startsWith(AuthConstants.BEARER_PREFIX)
                        ? securityUtils.extractBearerToken(accessToken)
                        : accessToken;
        if (token == null || token.isBlank()) return;
        jwtGenerator
                .parseClaimsQuietly(token)
                .ifPresent(
                        c -> {
                            long ttl =
                                    Math.max(
                                            AuthConstants.MIN_BLACKLIST_TTL_MS,
                                            c.getExpiration().getTime()
                                                    - System.currentTimeMillis());
                            tokenBlacklistService.blacklist(token, ttl);
                        });
    }

    private LoginResponse buildTokens(User user) {
        String id = user.getId().toString();
        return LoginResponse.builder()
                .accessToken(jwtGenerator.generateAccessToken(id, user.getEmail(), user.getRole()))
                .refreshToken(
                        jwtGenerator.generateRefreshToken(id, user.getEmail(), user.getRole()))
                .tokenType(AuthConstants.TOKEN_TYPE_BEARER)
                .expiresIn(jwtGenerator.getAccessTokenTtlSeconds())
                .user(userMapper.toResponse(user))
                .build();
    }
}

package com.shadowtools.features.identity.auth.service.impl;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.identity.auth.component.LoginLockout;
import com.shadowtools.features.identity.auth.dto.request.GoogleLoginRequest;
import com.shadowtools.features.identity.auth.dto.request.LoginRequest;
import com.shadowtools.features.identity.auth.dto.response.LoginResponse;
import com.shadowtools.features.identity.auth.dto.request.RefreshTokenRequest;
import com.shadowtools.features.identity.auth.dto.request.RegisterRequest;
import com.shadowtools.features.identity.auth.dto.response.UserResponse;
import com.shadowtools.features.identity.auth.mapper.UserMapper;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.identity.auth.repository.AuthSessionRepository;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import com.shadowtools.features.identity.auth.service.AuthService;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier.GoogleIdentity;
import com.shadowtools.features.identity.auth.component.RoleRegistry;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.security.jwt.JWTGenerator;
import com.shadowtools.security.jwt.JWTGenerator.TokenPair;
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
    private final AuthSessionRepository sessions;
    private final RoleRegistry roleRegistry;
    private final GoogleTokenVerifier googleTokenVerifier;
    private final SecretGenerator secretGenerator;
    private final SecurityUtils securityUtils;
    private final LoginLockout loginLockout;

    @Override
    public LoginResponse login(LoginRequest request) {
        loginLockout.assertOpen(request.getEmail());
        User user = userRepository.findLockedByEmailIgnoreCaseAndIsDeletedFalse(User.normalizeEmail(request.getEmail()))
                .orElse(null);
        if (user != null && !user.isHasPassword()) {
            throw BusinessException.unauthorized(
                    "This account uses Google sign-in. Sign in with Google or set a"
                            + " password in Account Settings.",
                    "GOOGLE_ONLY_ACCOUNT");
        }
        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            loginLockout.recordFailure(request.getEmail());
            throw BusinessException.unauthorized(
                    "The email or password is incorrect.", "INVALID_CREDENTIALS");
        }
        loginLockout.clear(request.getEmail());
        return completeLogin(user);
    }

    @Override
    public LoginResponse googleLogin(GoogleLoginRequest request) {
        GoogleIdentity g = googleTokenVerifier.verify(request.getIdToken());
        String email = User.normalizeEmail(g.getEmail());

        User user = userRepository.findLockedByGoogleSubAndIsDeletedFalse(g.getSub()).orElse(null);
        if (user == null) {
            user = userRepository.findLockedByEmailIgnoreCaseAndIsDeletedFalse(email).orElse(null);
            if (user != null) {
                // Case A: an existing account (email + password) signs in with Google -> link it
                if (user.getGoogleSub() != null && !user.getGoogleSub().equals(g.getSub())) {
                    throw BusinessException.conflict(
                            "This email is linked to a different Google account.",
                            "GOOGLE_ACCOUNT_MISMATCH");
                }
                requireActive(user);
                if (!user.isEmailVerified()) {
                    disablePassword(user);
                    sessions.revokeAll(user.getId());
                }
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
                disablePassword(user);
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

    private void disablePassword(User user) {
        user.setPassword(passwordEncoder.encode(
                secretGenerator.randomUrlSafeSecret(AuthConstants.PLACEHOLDER_PASSWORD_BYTES)));
        user.setHasPassword(false);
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
        user = userRepository.saveAndFlush(user);
        log.info("User logged in: id={}", user.getId());
        UUID sessionId = UUID.randomUUID();
        UUID refreshId = UUID.randomUUID();
        TokenPair tokens = generatePair(user, sessionId, refreshId);
        sessions.create(user.getId(), sessionId, refreshId, tokens.expiresAt());
        return response(user, tokens);
    }

    @Override
    public UserResponse register(RegisterRequest request) {
        String requested = User.normalizeEmail(request.getEmail());
        if (userRepository.existsByEmailIgnoreCase(requested)) {
            boolean googleOnly =
                    userRepository
                            .findByEmailIgnoreCaseAndIsDeletedFalse(requested)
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
        Claims claims = jwtGenerator.parseClaimsQuietly(request.getRefreshToken())
                .filter(c -> JWTGenerator.TYPE_REFRESH.equals(c.get(AuthConstants.CLAIM_TYPE, String.class)))
                .filter(c -> c.get(JWTGenerator.CLAIM_SESSION_ID, String.class) != null && c.getId() != null)
                .orElseThrow(this::invalidRefreshToken);
        UUID userId = UUID.fromString(claims.get(AuthConstants.CLAIM_USER_ID, String.class));
        UUID sessionId = UUID.fromString(claims.get(JWTGenerator.CLAIM_SESSION_ID, String.class));
        UUID presented = UUID.fromString(claims.getId());
        User user = userRepository.findForUpdate(userId)
                .filter(u -> u.getStatus() == Status.ACTIVE)
                .orElseThrow(this::invalidRefreshToken);
        if (claims.getExpiration().getTime() <= System.currentTimeMillis()) {
            throw invalidRefreshToken();
        }

        UUID replacement = UUID.randomUUID();
        TokenPair tokens = generatePair(user, sessionId, replacement);
        if (!sessions.rotate(userId, sessionId, presented, replacement, tokens.expiresAt())) {
            throw invalidRefreshToken();
        }
        return response(user, tokens);
    }

    private BusinessException invalidRefreshToken() {
        return BusinessException.unauthorized("Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    @Override
    public void logout() {
        // The security filter already validated the bearer and bound it to an active session.
        sessions.revoke(securityUtils.currentUserId(), securityUtils.currentSessionId());
    }

    private TokenPair generatePair(User user, UUID sessionId, UUID refreshId) {
        return jwtGenerator.generatePair(
                user.getId().toString(), user.getEmail(), user.getRole(), sessionId, refreshId);
    }

    private LoginResponse response(User user, TokenPair tokens) {
        return LoginResponse.builder()
                .accessToken(tokens.access())
                .refreshToken(tokens.refresh())
                .tokenType(AuthConstants.TOKEN_TYPE_BEARER)
                .expiresIn(jwtGenerator.getAccessTokenTtlSeconds())
                .user(userMapper.toResponse(user))
                .build();
    }
}

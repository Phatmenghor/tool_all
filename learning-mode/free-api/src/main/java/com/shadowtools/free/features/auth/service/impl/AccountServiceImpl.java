package com.shadowtools.free.features.auth.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.component.PasswordVault;
import com.shadowtools.free.features.auth.component.SessionTokens;
import com.shadowtools.free.features.auth.dto.request.ChangePasswordRequest;
import com.shadowtools.free.features.auth.dto.request.ForgotPasswordRequest;
import com.shadowtools.free.features.auth.dto.request.LoginRequest;
import com.shadowtools.free.features.auth.dto.request.ProfileRequest;
import com.shadowtools.free.features.auth.dto.request.RefreshRequest;
import com.shadowtools.free.features.auth.dto.request.RegisterRequest;
import com.shadowtools.free.features.auth.dto.request.ResetPasswordRequest;
import com.shadowtools.free.features.auth.dto.response.PasswordResetResponse;
import com.shadowtools.free.features.auth.dto.response.TokenResponse;
import com.shadowtools.free.features.auth.repository.CredentialRepository;
import com.shadowtools.free.features.auth.service.AccountService;
import com.shadowtools.free.features.auth.service.AuthenticationService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.constant.HeaderNames;
import com.shadowtools.free.shared.constant.TimeConstants;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Registration, sign-in, tokens, profile and password routes of the practice accounts. */
@Service
@RequiredArgsConstructor
public class AccountServiceImpl implements AccountService {

    private final AuthenticationService authentication;
    private final CredentialRepository credentials;
    private final SessionTokens tokens;
    private final PasswordVault vault;
    private final ResourceRepository repository;
    private final SandboxAccess access;
    private final ObjectMapper json;
    private final Clock clock;

    @Override
    @Transactional
    public ObjectNode register(HttpServletRequest request, RegisterRequest body) {
        long box = box(request);
        String email = body.getEmail().strip().toLowerCase(Locale.ROOT);
        String name = body.getUsername().strip();

        // Refuse a username or email that is already taken
        require(findUser(box, email, name) == null, 409, "DUPLICATE");

        // Build the user; the role is always the ordinary one
        long id = repository.next(box);
        ObjectNode user = json.createObjectNode()
                .put("id", id)
                .put("username", name)
                .put("name", name)
                .put("email", email)
                .put("status", "ACTIVE")
                .put("roleId", 2)
                .put("createdAt", clock.instant().toString());
        authentication.password(box, id, body.getPassword());
        repository.save(box, "users", id, user, maxRecords());

        return user;
    }

    @Override
    @Transactional
    public TokenResponse login(HttpServletRequest request, LoginRequest body) {
        long box = box(request);

        // Unknown user and wrong password look the same
        ObjectNode user = findUser(box, normalize(body.getEmail()), strip(body.getUsername()));
        require(user != null, 401, "INVALID_LOGIN");
        long id = user.path("id").asLong();
        verify(box, id, body.getPassword());

        return issuePair(box, id);
    }

    @Override
    @Transactional
    public TokenResponse refresh(HttpServletRequest request, RefreshRequest body) {
        long box = box(request);
        long id = tokens.resolve(box, body.getRefreshToken(), "refresh");

        // A refresh token works once
        tokens.revoke(box, body.getRefreshToken());

        return issuePair(box, id);
    }

    @Override
    @Transactional
    public void logout(HttpServletRequest request) {
        long box = box(request);
        ObjectNode user = signedIn(box, request);
        tokens.revokeAll(box, user.path("id").asLong());
    }

    @Override
    @Transactional(readOnly = true)
    public ObjectNode me(HttpServletRequest request) {
        long box = box(request);

        return signedIn(box, request).deepCopy();
    }

    @Override
    @Transactional
    public ObjectNode updateProfile(HttpServletRequest request, ProfileRequest body) {
        long box = box(request);
        ObjectNode user = signedIn(box, request).deepCopy();

        // Copy only the profile fields that were sent
        ObjectNode sent = json.valueToTree(body);
        sent.properties().removeIf(entry -> entry.getValue().isNull());
        user.setAll(sent);
        user.put("updatedAt", clock.instant().toString());
        repository.save(box, "users", user.path("id").asLong(), user, maxRecords());

        return user;
    }

    @Override
    @Transactional
    public void changePassword(HttpServletRequest request, ChangePasswordRequest body) {
        long box = box(request);
        long id = signedIn(box, request).path("id").asLong();

        // The current password must be right before a new one is accepted
        verify(box, id, body.getCurrentPassword());
        authentication.password(box, id, body.getNewPassword());
    }

    @Override
    @Transactional
    public PasswordResetResponse forgotPassword(HttpServletRequest request, ForgotPasswordRequest body) {
        long box = box(request);

        // Only the key holder may ask, never a signed-in user
        require(request.getHeader("Authorization") == null, 403, "KEY_OWNER_ONLY");
        ObjectNode user = findUser(box, normalize(body.getEmail()), strip(body.getUsername()));
        require(user != null, 404, "USER_NOT_FOUND");

        return PasswordResetResponse.builder().resetToken(tokens.issue(box, user.path("id").asLong(), "reset", 10)).build();
    }

    @Override
    @Transactional
    public void resetPassword(HttpServletRequest request, ResetPasswordRequest body) {
        long box = box(request);
        long id = tokens.resolve(box, body.getResetToken(), "reset");
        authentication.password(box, id, body.getNewPassword());
    }

    // ----- helpers

    /** The sandbox the request's API key opens (the key is required). */
    private long box(HttpServletRequest request) {
        return access.authorize(request, access.policy(false), "auth", "");
    }

    private int maxRecords() {
        return access.policy(false).getMaxRecords();
    }

    private ObjectNode signedIn(long box, HttpServletRequest request) {
        return authentication.current(box, request.getHeader("Authorization"), repository);
    }

    private void verify(long box, long user, String password) {
        var credential = credentials.findByBoxIdAndUserId(box, user);
        require(credential.isPresent() && password != null && vault.matches(password, credential.get().getVerification()), 401, "INVALID_LOGIN");
    }

    /** The access and refresh tokens of an active user. */
    private TokenResponse issuePair(long box, long id) {
        // Only an active user with an active role gets tokens
        authentication.current(box, HeaderNames.BEARER_PREFIX + tokens.issue(box, id, "access", TimeConstants.ACCESS_TOKEN_MINUTES), repository);

        return TokenResponse.builder()
                .accessToken(tokens.issue(box, id, "access", TimeConstants.ACCESS_TOKEN_MINUTES))
                .refreshToken(tokens.issue(box, id, "refresh", 1440))
                .build();
    }

    /** The user whose email or username matches, if any. */
    private ObjectNode findUser(long box, String email, String name) {
        return repository.visible(box, "users").values().stream()
                .filter(u -> (!email.isEmpty() && u.path("email").asText().equalsIgnoreCase(email))
                        || (!name.isEmpty() && u.path("username").asText().equalsIgnoreCase(name)))
                .findFirst()
                .orElse(null);
    }

    private static String normalize(String value) {
        return value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
    }

    private static String strip(String value) {
        return value == null ? "" : value.strip();
    }
}

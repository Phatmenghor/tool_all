package com.shadowtools.free.features.auth.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.auth.dto.request.ChangePasswordRequest;
import com.shadowtools.free.features.auth.dto.request.ForgotPasswordRequest;
import com.shadowtools.free.features.auth.dto.request.LoginRequest;
import com.shadowtools.free.features.auth.dto.request.ProfileRequest;
import com.shadowtools.free.features.auth.dto.request.RefreshRequest;
import com.shadowtools.free.features.auth.dto.request.RegisterRequest;
import com.shadowtools.free.features.auth.dto.request.ResetPasswordRequest;
import com.shadowtools.free.features.auth.dto.response.PasswordResetResponse;
import com.shadowtools.free.features.auth.dto.response.TokenResponse;
import jakarta.servlet.http.HttpServletRequest;

/** The /auth routes of the practice accounts inside the sandbox that the request's API key opens. */
public interface AccountService {

    /** Creates a user with the ordinary role. */
    ObjectNode register(HttpServletRequest request, RegisterRequest body);

    TokenResponse login(HttpServletRequest request, LoginRequest body);

    /** Trades a refresh token for a new pair; the old refresh token stops working. */
    TokenResponse refresh(HttpServletRequest request, RefreshRequest body);

    void logout(HttpServletRequest request);

    ObjectNode me(HttpServletRequest request);

    ObjectNode updateProfile(HttpServletRequest request, ProfileRequest body);

    void changePassword(HttpServletRequest request, ChangePasswordRequest body);

    /** Reset tokens go only to key holders, never to a signed-in user. */
    PasswordResetResponse forgotPassword(HttpServletRequest request, ForgotPasswordRequest body);

    void resetPassword(HttpServletRequest request, ResetPasswordRequest body);
}

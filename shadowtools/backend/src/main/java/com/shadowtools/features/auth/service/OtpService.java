package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.dto.request.OtpSendRequest;
import com.shadowtools.features.auth.dto.request.OtpVerifyRequest;
import com.shadowtools.features.auth.dto.response.OtpSendResponse;
import com.shadowtools.features.auth.dto.response.OtpVerifyResponse;
import java.time.Duration;
import lombok.Value;

/**
 * Redis-backed (shadowtools:otp:* keys) with a thread-safe in-memory fallback when Redis is not
 * connected (H2 / unit tests, or a Redis outage). Keys: ban:&lt;email&gt; (24 h),
 * cooldown:&lt;email&gt; (60 s), code:&lt;email&gt;:&lt;purpose&gt; (5 min, salted SHA-256),
 * fail:&lt;email&gt; (24 h).
 */
public interface OtpService {

    /**
     * A freshly generated code. Only the caller that emails it ever sees the plaintext; it is
     * stored salted and hashed.
     */
    @Value
    static class IssuedOtp {
        String code;
        int expiresInSeconds;
    }

    Duration OTP_TTL = Duration.ofMinutes(5);

    Duration COOLDOWN = Duration.ofSeconds(60);

    Duration FAIL_TTL = Duration.ofHours(24);

    Duration BAN_TTL = Duration.ofHours(24);

    int MAX_FAILS = 3;

    // ───────────────────────────── API ─────────────────────────────

    /** Issues and emails a verification code, rolling back the code if delivery fails. */
    OtpSendResponse send(OtpSendRequest request);

    /** Verifies a submitted code and returns the confirmation payload. */
    OtpVerifyResponse verify(OtpVerifyRequest request);

    /** Creates a verification code and records its expiry and resend cooldown. */
    IssuedOtp issue(String email, String purpose);

    /** Checks and consumes the code, applying failure and lockout limits. */
    void verify(String email, String code, String purpose);

    /** Discards the issued verification code after a failed delivery. */
    void discard(String email, String purpose);
}

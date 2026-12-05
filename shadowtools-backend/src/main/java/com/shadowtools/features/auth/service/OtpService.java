package com.shadowtools.features.auth.service;

/** One-time 6-digit codes with a 5-minute lifetime, a 60 s resend cooldown and a 24 h ban after 3 wrong codes (per email). */
public interface OtpService {

    /** A freshly generated code. Only the caller that emails it ever sees the plaintext; it is stored salted and hashed. */
    record IssuedOtp(String code, int expiresInSeconds) {}

    /**
     * Ban check, then cooldown, then generate + store.
     * @throws com.shadowtools.exception.BusinessException 429 OTP_EMAIL_BANNED or OTP_COOLDOWN
     */
    IssuedOtp issue(String email, String purpose);

    /**
     * Ban check first. A correct code is consumed (single use). A wrong or expired code counts as a failure; the 3rd failure bans the email for 24 h.
     * @throws com.shadowtools.exception.BusinessException 400 OTP_INVALID (with attemptsRemaining) / OTP_EXPIRED_OR_INVALID, 429 OTP_EMAIL_BANNED
     */
    void verify(String email, String code, String purpose);

    /** Forgets the active code and the resend cooldown (used when the email could not be delivered). */
    void discard(String email, String purpose);
}

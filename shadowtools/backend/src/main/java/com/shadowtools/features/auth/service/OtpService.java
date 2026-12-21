package com.shadowtools.features.auth.service;

import com.shadowtools.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * Redis-backed (shadowtools:otp:* keys) with a thread-safe in-memory fallback when Redis is not connected (H2 / unit tests, or a Redis outage).
 * Keys: ban:&lt;email&gt; (24 h), cooldown:&lt;email&gt; (60 s), code:&lt;email&gt;:&lt;purpose&gt; (5 min, salted SHA-256), fail:&lt;email&gt; (24 h).
 */
public interface OtpService {

    /** A freshly generated code. Only the caller that emails it ever sees the plaintext; it is stored salted and hashed. */
    record IssuedOtp(String code, int expiresInSeconds) {}

    Duration OTP_TTL = Duration.ofMinutes(5);

    Duration COOLDOWN = Duration.ofSeconds(60);

    Duration FAIL_TTL = Duration.ofHours(24);

    Duration BAN_TTL = Duration.ofHours(24);

    int MAX_FAILS = 3;

    // ───────────────────────────── API ─────────────────────────────

    public IssuedOtp issue(String email, String purpose);

    void verify(String email, String code, String purpose);

    void discard(String email, String purpose);
}

package com.shadowtools.features.auth.service.impl;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.dto.request.OtpSendRequest;
import com.shadowtools.features.auth.dto.request.OtpVerifyRequest;
import com.shadowtools.features.auth.dto.response.OtpSendResponse;
import com.shadowtools.features.auth.dto.response.OtpVerifyResponse;
import com.shadowtools.features.middleware.mail.service.EmailService;
import com.shadowtools.features.auth.service.OtpService;
import com.shadowtools.shared.component.SecretGenerator;
import com.shadowtools.shared.constants.AuthConstants;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import lombok.Value;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

/** Manages email verification codes and attempt limits with Redis and a local fallback. */
@Service
@Slf4j
public class OtpServiceImpl implements OtpService {
    private static final String P = "shadowtools:otp:";

    private final StringRedisTemplate redis; // null when Redis is not available
    private final EmailService emailService;
    private final SecretGenerator secretGenerator;
    private final Clock clock;
    private final MemoryStore memory;
    private volatile long redisRetryAt = 0;

    @Autowired
    public OtpServiceImpl(
            ObjectProvider<StringRedisTemplate> redis,
            ObjectProvider<EmailService> emailService,
            SecretGenerator secretGenerator) {
        this(
                redis.getIfAvailable(),
                emailService.getIfAvailable(),
                secretGenerator,
                Clock.systemUTC());
    }

    /** For tests: no Redis (or a given one) and a controllable clock. */
    OtpServiceImpl(StringRedisTemplate redis, Clock clock) {
        this(redis, null, new SecretGenerator(), clock);
    }

    private OtpServiceImpl(
            StringRedisTemplate redis,
            EmailService emailService,
            SecretGenerator secretGenerator,
            Clock clock) {
        this.redis = redis;
        this.emailService = emailService;
        this.secretGenerator = secretGenerator;
        this.clock = clock;
        this.memory = new MemoryStore(clock);
    }

    @Override
    public OtpSendResponse send(OtpSendRequest request) {
        IssuedOtp otp = issue(request.getEmail(), request.getPurpose());
        try {
            String delivery =
                    emailService.sendOtpEmail(
                            request.getEmail().trim().toLowerCase(),
                            otp.getCode(),
                            request.getPurpose(),
                            otp.getExpiresInSeconds() / 60);
            return new OtpSendResponse(true, otp.getExpiresInSeconds(), delivery);
        } catch (RuntimeException e) {
            discard(request.getEmail(), request.getPurpose());
            throw e;
        }
    }

    @Override
    public OtpVerifyResponse verify(OtpVerifyRequest request) {
        verify(request.getEmail(), request.getCode(), request.getPurpose());
        return new OtpVerifyResponse(true);
    }

    @Override
    // ───────────────────────────── public API ─────────────────────────────

    public IssuedOtp issue(String email, String purpose) {
        String e = norm(email), pur = purposeOf(purpose);
        requireNotBanned(e);
        if (!setIfAbsent(P + "cooldown:" + e, "1", COOLDOWN)) {
            long wait = Math.max(1, remainingSeconds(P + "cooldown:" + e));
            throw BusinessException.tooManyRequests(
                    "Please wait " + wait + " seconds before requesting another code.",
                    "OTP_COOLDOWN");
        }
        String code = secretGenerator.randomNumericCode(AuthConstants.OTP_CODE_DIGITS);
        set(
                P + "code:" + e + ":" + pur,
                hash(code, e, pur, secretGenerator.randomBytes(AuthConstants.OTP_SALT_BYTES)),
                OTP_TTL);
        return new IssuedOtp(code, (int) OTP_TTL.toSeconds());
    }

    @Override
    public void verify(String email, String code, String purpose) {
        String e = norm(email), pur = purposeOf(purpose);
        requireNotBanned(e);
        String key = P + "code:" + e + ":" + pur;
        String stored = get(key);
        if (stored == null) {
            registerFailure(e, key);
            throw BusinessException.badRequest(
                    "The code has expired or is not valid. Request a new one.",
                    "OTP_EXPIRED_OR_INVALID",
                    null);
        }
        if (!matches(stored, code == null ? "" : code.trim(), e, pur)) {
            long fails = registerFailure(e, key);
            int left = (int) (MAX_FAILS - fails);
            throw BusinessException.badRequest(
                    "Incorrect code. "
                            + left
                            + (left == 1 ? " attempt" : " attempts")
                            + " remaining.",
                    "OTP_INVALID",
                    Map.of("attemptsRemaining", left));
        }
        delete(key);
        delete(P + "fail:" + e);
    }

    @Override
    public void discard(String email, String purpose) {
        String e = norm(email);
        delete(P + "code:" + e + ":" + purposeOf(purpose));
        delete(P + "cooldown:" + e);
    }

    // ───────────────────────────── rules ─────────────────────────────

    /**
     * Counts a failure; the 3rd bans the email for 24 h, drops the active code and answers 429.
     * Returns the failure count otherwise.
     */
    private long registerFailure(String e, String codeKey) {
        long fails = increment(P + "fail:" + e, FAIL_TTL);
        if (fails >= MAX_FAILS) {
            set(P + "ban:" + e, "1", BAN_TTL);
            delete(codeKey);
            delete(P + "fail:" + e);
            throw banned(
                    BAN_TTL.toSeconds(),
                    "Too many failed OTP attempts. This email is temporarily blocked for 24"
                            + " hours.");
        }
        return fails;
    }

    private void requireNotBanned(String e) {
        String key = P + "ban:" + e;
        if (get(key) != null) {
            long left = Math.max(1, remainingSeconds(key));
            throw banned(
                    left,
                    "Too many failed OTP attempts. This email is temporarily blocked for "
                            + human(left)
                            + ".");
        }
    }

    private static BusinessException banned(long seconds, String message) {
        return BusinessException.tooManyRequests(
                message, "OTP_EMAIL_BANNED", Map.of("retryAfterSeconds", seconds));
    }

    private static String human(long seconds) {
        long h = seconds / 3600, m = (seconds % 3600) / 60;
        if (h > 0)
            return h + (h == 1 ? " hour " : " hours ") + m + (m == 1 ? " minute" : " minutes");
        return Math.max(1, m) + (m <= 1 ? " minute" : " minutes");
    }

    // ───────────────────────────── hashing ─────────────────────────────

    /**
     * "base64(salt):hex(sha256(salt | email | purpose | code))" - the plaintext code is never
     * stored.
     */
    private static String hash(String code, String email, String purpose, byte[] salt) {
        return Base64.getEncoder().encodeToString(salt)
                + ":"
                + HexFormat.of().formatHex(digest(salt, email, purpose, code));
    }

    private static boolean matches(String stored, String code, String email, String purpose) {
        int i = stored.indexOf(':');
        if (i < 0) return false;
        byte[] salt = Base64.getDecoder().decode(stored.substring(0, i));
        byte[] expected = HexFormat.of().parseHex(stored.substring(i + 1));
        return MessageDigest.isEqual(expected, digest(salt, email, purpose, code)); // constant time
    }

    private static byte[] digest(byte[] salt, String email, String purpose, String code) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(salt);
            md.update((email + "|" + purpose + "|" + code).getBytes(StandardCharsets.UTF_8));
            return md.digest();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String norm(String email) {
        if (email == null || email.isBlank())
            throw BusinessException.badRequest("Email is required");
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String purposeOf(String purpose) {
        return purpose == null || purpose.isBlank()
                ? "GENERIC"
                : purpose.trim().toUpperCase(Locale.ROOT);
    }

    // ───────────────────────────── storage (Redis, else memory) ─────────────────────────────

    private boolean useRedis() {
        return redis != null && clock.millis() >= redisRetryAt;
    }

    private void redisDown(RuntimeException ex) {
        redisRetryAt = clock.millis() + 30_000;
        log.warn("Redis unavailable for OTP, using in-memory store for 30 s: {}", ex.getMessage());
    }

    private String get(String key) {
        if (useRedis()) {
            try {
                return redis.opsForValue().get(key);
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        return memory.get(key);
    }

    private void set(String key, String value, Duration ttl) {
        if (useRedis()) {
            try {
                redis.opsForValue().set(key, value, ttl);
                return;
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        memory.set(key, value, ttl);
    }

    private boolean setIfAbsent(String key, String value, Duration ttl) {
        if (useRedis()) {
            try {
                return Boolean.TRUE.equals(redis.opsForValue().setIfAbsent(key, value, ttl));
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        return memory.setIfAbsent(key, value, ttl);
    }

    private long increment(String key, Duration ttl) {
        if (useRedis()) {
            try {
                Long n = redis.opsForValue().increment(key);
                if (n != null && n == 1L) redis.expire(key, ttl);
                return n == null ? 1 : n;
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        return memory.increment(key, ttl);
    }

    private void delete(String key) {
        if (useRedis()) {
            try {
                redis.delete(key);
                return;
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        memory.delete(key);
    }

    private long remainingSeconds(String key) {
        if (useRedis()) {
            try {
                Long s = redis.getExpire(key, TimeUnit.SECONDS);
                return s == null || s < 0 ? 0 : s;
            } catch (RuntimeException ex) {
                redisDown(ex);
            }
        }
        return memory.remainingSeconds(key);
    }

    /** Test hook: the stored (hashed) value of a code. */
    String storedCode(String email, String purpose) {
        return get(P + "code:" + norm(email) + ":" + purposeOf(purpose));
    }

    /** Thread-safe TTL map on the given clock. */
    private static final class MemoryStore {
        @Value
        private static class Entry {
            String value;
            long expiresAt;
        }

        private final ConcurrentHashMap<String, Entry> map = new ConcurrentHashMap<>();
        private final Clock clock;

        MemoryStore(Clock clock) {
            this.clock = clock;
        }

        private Entry live(String key) {
            Entry e = map.get(key);
            if (e != null && e.expiresAt <= clock.millis()) {
                map.remove(key, e);
                return null;
            }
            return e;
        }

        String get(String key) {
            Entry e = live(key);
            return e == null ? null : e.value;
        }

        void set(String key, String value, Duration ttl) {
            map.put(key, new Entry(value, clock.millis() + ttl.toMillis()));
        }

        boolean setIfAbsent(String key, String value, Duration ttl) {
            long now = clock.millis();
            boolean[] created = {false};
            map.compute(
                    key,
                    (k, old) -> {
                        if (old != null && old.expiresAt > now) return old;
                        created[0] = true;
                        return new Entry(value, now + ttl.toMillis());
                    });
            return created[0];
        }

        long increment(String key, Duration ttl) {
            long now = clock.millis();
            long[] out = {0};
            map.compute(
                    key,
                    (k, old) -> {
                        if (old == null || old.expiresAt <= now) {
                            out[0] = 1;
                            return new Entry("1", now + ttl.toMillis());
                        }
                        out[0] = Long.parseLong(old.value) + 1;
                        return new Entry(
                                String.valueOf(out[0]),
                                old.expiresAt); // the 24 h window starts at the first failure
                    });
            return out[0];
        }

        void delete(String key) {
            map.remove(key);
        }

        long remainingSeconds(String key) {
            Entry e = live(key);
            return e == null ? 0 : Math.max(0, (e.expiresAt - clock.millis() + 999) / 1000);
        }
    }
}

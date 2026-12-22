package com.shadowtools.free.features.auth.component;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.features.auth.models.AuthSession;
import com.shadowtools.free.features.auth.repository.AuthSessionRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.component.SecretGenerator;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Issues, checks and removes practice sign-in tokens; only the hash of a token is stored. */
@Component
@RequiredArgsConstructor
public class SessionTokens {

    private final AuthSessionRepository sessions;
    private final SecretGenerator secrets;
    private final Clock clock;

    /** Creates a token of the given purpose that lives for {@code minutes}; the raw token is returned once. */
    public String issue(long box, long user, String purpose, int minutes) {
        String token = secrets.randomUrlSafeSecret(32);

        AuthSession session = new AuthSession();
        session.setDigest(DigestHasher.hash(token));
        session.setBoxId(box);
        session.setUserId(user);
        session.setPurpose(purpose);
        session.setExpires(clock.millis() + minutes * 60_000L);
        sessions.save(session);

        return token;
    }

    /** The user a live token of this purpose belongs to; 401 when it is missing, wrong, expired or of another sandbox. */
    public long resolve(long box, String raw, String purpose) {
        require(raw != null && !raw.isBlank(), 401, "TOKEN_REQUIRED");
        AuthSession session = sessions
                .findByBoxIdAndDigestAndPurposeAndExpiresGreaterThan(box, DigestHasher.hash(raw), purpose, clock.millis())
                .orElse(null);
        require(session != null, 401, "INVALID_TOKEN");

        return session.getUserId();
    }

    public void revoke(long box, String raw) {
        sessions.deleteToken(box, DigestHasher.hash(raw));
    }

    public void revokeAll(long box, long user) {
        sessions.deleteForUser(box, user);
    }
}

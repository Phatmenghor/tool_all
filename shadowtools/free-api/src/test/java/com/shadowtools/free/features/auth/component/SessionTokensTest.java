package com.shadowtools.free.features.auth.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.auth.models.AuthSession;
import com.shadowtools.free.features.auth.repository.AuthSessionRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.component.SecretGenerator;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class SessionTokensTest {

    private static final long NOW = 1_800_000_000_000L;

    private final AuthSessionRepository sessions = mock(AuthSessionRepository.class);
    private final SessionTokens tokens =
            new SessionTokens(sessions, new SecretGenerator(), Clock.fixed(Instant.ofEpochMilli(NOW), ZoneOffset.UTC));

    @Test
    void issueStoresOnlyTheHashAndTheExpiry() {
        String raw = tokens.issue(1, 2, "access", 15);

        ArgumentCaptor<AuthSession> saved = ArgumentCaptor.forClass(AuthSession.class);
        verify(sessions).save(saved.capture());
        assertThat(saved.getValue().getDigest()).isEqualTo(DigestHasher.hash(raw)).isNotEqualTo(raw);
        assertThat(saved.getValue().getExpires()).isEqualTo(NOW + 15 * 60_000L);
        assertThat(saved.getValue().getPurpose()).isEqualTo("access");
    }

    @Test
    void resolveReturnsTheUserOfALiveToken() {
        AuthSession live = new AuthSession();
        live.setUserId(42);
        when(sessions.findByBoxIdAndDigestAndPurposeAndExpiresGreaterThan(1, DigestHasher.hash("tok"), "access", NOW))
                .thenReturn(Optional.of(live));

        assertThat(tokens.resolve(1, "tok", "access")).isEqualTo(42);
    }

    @Test
    void resolveRefusesMissingBlankAndUnknownTokens() {
        when(sessions.findByBoxIdAndDigestAndPurposeAndExpiresGreaterThan(anyLong(), anyString(), anyString(), anyLong()))
                .thenReturn(Optional.empty());

        assertThat(assertThrows(ApiException.class, () -> tokens.resolve(1, null, "access")).getMessage()).isEqualTo("TOKEN_REQUIRED");
        assertThat(assertThrows(ApiException.class, () -> tokens.resolve(1, " ", "access")).getStatus()).isEqualTo(401);
        assertThat(assertThrows(ApiException.class, () -> tokens.resolve(1, "nope", "access")).getMessage()).isEqualTo("INVALID_TOKEN");
    }

    @Test
    void revokeDeletesByHash() {
        tokens.revoke(1, "tok");
        tokens.revokeAll(1, 2);

        verify(sessions).deleteToken(1, DigestHasher.hash("tok"));
        verify(sessions).deleteForUser(1, 2);
    }
}

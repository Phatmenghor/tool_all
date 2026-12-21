package com.movie.features.auth.models;

import com.movie.shared.domain.BaseUUIDEntity;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Hash of one issued refresh token; a token can be used once. */
@Getter
@Setter
@Entity
@NoArgsConstructor
@Table(name = "refresh_tokens")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", updatable = false, nullable = false))
public class RefreshToken extends BaseUUIDEntity {
    @Column(name = "token_hash", nullable = false, updatable = false)
    private String tokenHash;

    private UUID sessionId;
    private Instant consumedAt;

    /** Creates an unused token record for a session. */
    public RefreshToken(String tokenHash, UUID sessionId) {
        this.tokenHash = tokenHash;
        this.sessionId = sessionId;
    }

    /** Marks the token as used. */
    public void consume() {
        consumedAt = Instant.now();
    }
}

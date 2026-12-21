package com.movie.features.auth.repository;

import com.movie.features.auth.models.RefreshToken;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

/** Persistence for issued refresh tokens. */
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {
    /** Finds a token record by the SHA-256 hash of the token. */
    Optional<RefreshToken> findByTokenHash(String tokenHash);
}

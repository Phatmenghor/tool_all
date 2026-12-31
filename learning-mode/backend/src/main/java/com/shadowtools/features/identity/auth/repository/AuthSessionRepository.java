package com.shadowtools.features.identity.auth.repository;

import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Repository;

/** Shares session state across backend instances and participates in account transactions. */
@Repository
@RequiredArgsConstructor
public class AuthSessionRepository {

    private final JdbcTemplate jdbc;

    public void create(UUID userId, UUID sessionId, UUID refreshId, long expiresAt) {
        jdbc.update("""
                INSERT INTO auth_sessions (user_id, id, refresh_id, expires_at_ms)
                VALUES (?, ?, ?, ?)
                """, userId, sessionId, refreshId, expiresAt);
    }

    public boolean rotate(
            UUID userId, UUID sessionId, UUID presented, UUID replacement, long expiresAt) {
        return jdbc.update("""
                UPDATE auth_sessions SET refresh_id = ?, expires_at_ms = ?
                WHERE user_id = ? AND id = ? AND refresh_id = ? AND expires_at_ms > ?
                """, replacement, expiresAt, userId, sessionId, presented,
                System.currentTimeMillis()) == 1;
    }

    public boolean isActive(UUID userId, UUID sessionId) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FROM auth_sessions
                WHERE user_id = ? AND id = ? AND expires_at_ms > ?
                """, Integer.class, userId, sessionId, System.currentTimeMillis()) == 1;
    }

    public void revoke(UUID userId, UUID sessionId) {
        jdbc.update("DELETE FROM auth_sessions WHERE user_id = ? AND id = ?", userId, sessionId);
    }

    public void revokeAll(UUID userId) {
        jdbc.update("DELETE FROM auth_sessions WHERE user_id = ?", userId);
    }

    @Scheduled(fixedDelayString = "PT1H")
    public void deleteExpired() {
        jdbc.update("DELETE FROM auth_sessions WHERE expires_at_ms <= ?", System.currentTimeMillis());
    }
}

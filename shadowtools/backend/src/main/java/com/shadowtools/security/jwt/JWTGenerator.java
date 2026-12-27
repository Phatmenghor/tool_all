package com.shadowtools.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;
import java.util.UUID;

/** Issues and validates application access and refresh tokens. */
@Component
@Slf4j
public class JWTGenerator {

    public static final String CLAIM_SESSION_ID = "sid";
    public static final String TYPE_ACCESS = "access";
    public static final String TYPE_REFRESH = "refresh";

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${jwt.expiration}")
    private long jwtExpiration;

    @Value("${jwt.refresh-token-expiration}")
    private long refreshTokenExpiration;

    private SecretKey signingKey;

    @PostConstruct
    void init() {
        if (jwtSecret.isBlank() || jwtSecret.length() < 64) {
            throw new IllegalStateException(
                    "JWT_SECRET is not configured or is too short (minimum 64 characters). "
                            + "Set the JWT_SECRET environment variable before starting.");
        }
        if (jwtExpiration <= 0 || refreshTokenExpiration <= 0) {
            throw new IllegalStateException("JWT token expiration values must be positive.");
        }
        this.signingKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
    }

    public record TokenPair(String access, String refresh, long expiresAt) {}

    public TokenPair generatePair(String userId, String email, String role,
                                  UUID sessionId, UUID refreshId) {
        Date now = new Date();
        long accessExpiry = now.getTime() + jwtExpiration;
        long refreshExpiry = now.getTime() + refreshTokenExpiration;
        return new TokenPair(
                build(userId, email, role, sessionId, UUID.randomUUID(), TYPE_ACCESS, now, accessExpiry),
                build(userId, email, role, sessionId, refreshId, TYPE_REFRESH, now, refreshExpiry),
                Math.max(accessExpiry, refreshExpiry));
    }

    public long getAccessTokenTtlSeconds() {
        return jwtExpiration / 1000;
    }

    private String build(String userId, String email, String role, UUID sessionId, UUID tokenId,
                         String type, Date now, long expiresAt) {
        return Jwts.builder()
                .subject(email)
                .id(tokenId.toString())
                .claim("userId", userId)
                .claim("role", role)
                .claim("type", type)
                .claim(CLAIM_SESSION_ID, sessionId.toString())
                .issuedAt(now)
                .expiration(new Date(expiresAt))
                .signWith(signingKey, Jwts.SIG.HS512)
                .compact();
    }

    /** Returns validated claims or an empty result when the token cannot be used. */
    public Optional<Claims> parseClaimsQuietly(String token) {
        try {
            return Optional.of(
                    Jwts.parser()
                            .verifyWith(signingKey)
                            .build()
                            .parseSignedClaims(token)
                            .getPayload());
        } catch (Exception e) {
            log.debug("JWT parsing failed: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}

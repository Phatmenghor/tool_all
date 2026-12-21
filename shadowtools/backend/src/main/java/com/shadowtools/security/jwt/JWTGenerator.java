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

/** Issues and validates application access and refresh tokens. */
@Component
@Slf4j
public class JWTGenerator {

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

    /** Issues a token for authenticating API requests. */
    public String generateAccessToken(String userId, String email, String role) {
        return build(userId, email, role, TYPE_ACCESS, jwtExpiration);
    }

    /** Issues a token for renewing an authenticated session. */
    public String generateRefreshToken(String userId, String email, String role) {
        return build(userId, email, role, TYPE_REFRESH, refreshTokenExpiration);
    }

    public long getAccessTokenTtlSeconds() {
        return jwtExpiration / 1000;
    }

    private String build(String userId, String email, String role, String type, long ttl) {
        Date now = new Date();
        return Jwts.builder()
                .subject(email)
                .claim("userId", userId)
                .claim("role", role)
                .claim("type", type)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + ttl))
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
            log.debug("JWT parsing failed: {}", e.getMessage());
            return Optional.empty();
        }
    }
}

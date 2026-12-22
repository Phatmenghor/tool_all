package com.movie.security.jwt;

import com.movie.config.SessionProperties;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import lombok.extern.slf4j.Slf4j;

import javax.crypto.SecretKey;

import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

/** Issues and verifies the short-lived access tokens. */
@Slf4j
@Component
public class JWTGenerator {
    /** Value of the {@code type} claim of an access token. */
    public static final String TYPE_ACCESS = "access";

    private static final long MILLIS_PER_SECOND = 1000L;

    private final SecretKey signingKey;
    private final String issuer;
    private final long expirationMillis;

    /** Builds the signing key from the validated configuration. */
    public JWTGenerator(SessionProperties properties) {
        this.signingKey =
                Keys.hmacShaKeyFor(properties.getSecret().getBytes(StandardCharsets.UTF_8));
        this.issuer = properties.getIssuer();
        this.expirationMillis = properties.getExpiration();
    }

    /** Access token lifetime in whole seconds. */
    public long getAccessTokenTtlSeconds() {
        return expirationMillis / MILLIS_PER_SECOND;
    }

    /** Signs an access token for the account and session. */
    public String generateAccessToken(String userId, String email, String role, String sessionId) {
        Date now = new Date();
        return Jwts.builder()
                .issuer(issuer)
                .subject(email)
                .claim("sid", sessionId)
                .claim("userId", userId)
                .claim("role", role)
                .claim("type", TYPE_ACCESS)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + expirationMillis))
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();
    }

    /** Verifies a token; any invalid token is simply empty, never an error. */
    public Optional<Claims> parseClaimsQuietly(String token) {
        try {
            return Optional.of(
                    Jwts.parser()
                            .verifyWith(signingKey)
                            .requireIssuer(issuer)
                            .build()
                            .parseSignedClaims(token)
                            .getPayload());
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("Access token rejected: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}

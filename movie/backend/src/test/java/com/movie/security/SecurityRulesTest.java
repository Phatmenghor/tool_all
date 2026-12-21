package com.movie.security;

import static org.junit.jupiter.api.Assertions.*;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

class SecurityRulesTest {
    @Test
    void accessTokenUsesTheReferenceClaimsAndShadowMoviesIssuer() {
        String secret = "a".repeat(64);
        var signer = new com.movie.security.jwt.JWTGenerator();
        try {
            var key = signer.getClass().getDeclaredField("jwtSecret");
            key.setAccessible(true);
            key.set(signer, secret);
            var ttl = signer.getClass().getDeclaredField("jwtExpiration");
            ttl.setAccessible(true);
            ttl.set(signer, 300000L);
            var init = signer.getClass().getDeclaredMethod("init");
            init.setAccessible(true);
            init.invoke(signer);
        } catch (ReflectiveOperationException exception) {
            throw new AssertionError(exception);
        }
        String session = java.util.UUID.randomUUID().toString();
        var token = signer.generateAccessToken("1", "tester@movie.local", "ADMIN", session);
        var claims =
                Jwts.parser()
                        .verifyWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)))
                        .requireIssuer("shadowmovies")
                        .build()
                        .parseSignedClaims(token)
                        .getPayload();
        assertEquals("1", claims.get("userId", String.class));
        assertEquals(session, claims.get("sid", String.class));
        assertEquals("access", claims.get("type", String.class));
    }

    @Test
    void passwordsRequireSixCharactersAndFitTheBcryptByteLimit() {
        assertFalse(Security.validPassword("abcde"));
        assertTrue(Security.validPassword("abcdef"));
        assertFalse(Security.validPassword("😀".repeat(5)));
        assertTrue(Security.validPassword("😀".repeat(6)));
        assertTrue(Security.validPassword("界".repeat(24)));
        assertFalse(Security.validPassword("界".repeat(25)));
    }
}

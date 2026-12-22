package com.movie.security;

import static org.junit.jupiter.api.Assertions.*;

import com.movie.support.Jwt;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

class SecurityRulesTest {
    @Test
    void accessTokenUsesTheReferenceClaimsAndShadowMoviesIssuer() {
        String secret = "a".repeat(64);
        var signer = Jwt.generator(secret, 300000L);
        String session = UUID.randomUUID().toString();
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

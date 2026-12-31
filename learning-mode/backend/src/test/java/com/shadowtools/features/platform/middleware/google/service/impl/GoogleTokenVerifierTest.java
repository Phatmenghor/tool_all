package com.shadowtools.features.platform.middleware.google.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier.GoogleIdentity;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.interfaces.RSAPublicKey;
import java.util.Arrays;
import java.util.Base64;
import java.util.Date;
import java.util.Map;

/**
 * Real RS256 signatures with a throw-away key pair: the verifier's checks run without any network
 * call.
 */
class GoogleTokenVerifierTest {

    private static final String CLIENT = "client-123.apps.googleusercontent.com";
    private static KeyPair pair, other;

    @BeforeAll
    static void keys() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        pair = g.generateKeyPair();
        other = g.generateKeyPair();
    }

    private GoogleTokenVerifierImpl verifier(String clientId) {
        GoogleTokenVerifierImpl v = new GoogleTokenVerifierImpl(new ObjectMapper(), clientId);
        v.useKeys(Map.of("kid-1", pair.getPublic()));
        return v;
    }

    private String token(
            KeyPair signer,
            String kid,
            String iss,
            String aud,
            Object emailVerified,
            long expiresInMs) {
        return Jwts.builder()
                .header()
                .keyId(kid)
                .and()
                .issuer(iss)
                .audience()
                .add(aud)
                .and()
                .subject("1234567890")
                .claim("email", "Person@Gmail.com")
                .claim("email_verified", emailVerified)
                .claim("name", "Person")
                .claim("picture", "https://img/p.png")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expiresInMs))
                .signWith(signer.getPrivate(), Jwts.SIG.RS256)
                .compact();
    }

    private void rejected(GoogleTokenVerifierImpl v, String token, int status) {
        BusinessException e = assertThrows(BusinessException.class, () -> v.verify(token));
        assertEquals(status, e.getStatus().value());
    }

    @Test
    void acceptsValidToken() {
        GoogleIdentity id =
                verifier(CLIENT)
                        .verify(
                                token(
                                        pair,
                                        "kid-1",
                                        "https://accounts.google.com",
                                        CLIENT,
                                        true,
                                        600_000));
        assertEquals("1234567890", id.getSub());
        assertEquals("Person@Gmail.com", id.getEmail());
        assertEquals("Person", id.getName());
        assertEquals("https://img/p.png", id.getPicture());
        // the short issuer form is accepted too, and a string "true" for email_verified
        assertNotNull(
                verifier(CLIENT)
                        .verify(
                                token(
                                        pair,
                                        "kid-1",
                                        "accounts.google.com",
                                        CLIENT,
                                        "true",
                                        600_000)));
    }

    @Test
    void rejectsBadTokens() {
        GoogleTokenVerifierImpl v = verifier(CLIENT);
        rejected(
                v,
                token(pair, "kid-1", "https://accounts.google.com", CLIENT, true, -600_000),
                401); // expired
        rejected(
                v,
                token(pair, "kid-1", "https://evil.example", CLIENT, true, 600_000),
                401); // wrong issuer
        rejected(
                v,
                token(pair, "kid-1", "https://accounts.google.com", "other-client", true, 600_000),
                401); // wrong audience
        rejected(
                v,
                token(other, "kid-1", "https://accounts.google.com", CLIENT, true, 600_000),
                401); // signed by someone else
        rejected(
                v,
                token(pair, "kid-unknown", "https://accounts.google.com", CLIENT, true, 600_000),
                401); // unknown key id
        rejected(
                v,
                token(pair, "kid-1", "https://accounts.google.com", CLIENT, false, 600_000),
                401); // email not verified
        rejected(v, "not-a-jwt", 401);
        rejected(v, "", 401);
    }

    @Test
    void notConfiguredIs503() {
        rejected(
                verifier(""),
                token(pair, "kid-1", "https://accounts.google.com", CLIENT, true, 600_000),
                503);
    }

    @Test
    void parsesJwks() throws Exception {
        RSAPublicKey pub = (RSAPublicKey) pair.getPublic();
        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        String jwks =
                "{\"keys\":[{\"kty\":\"RSA\",\"kid\":\"abc\",\"alg\":\"RS256\",\"use\":\"sig\",\"n\":\""
                        + enc.encodeToString(unsigned(pub.getModulus()))
                        + "\",\"e\":\""
                        + enc.encodeToString(unsigned(pub.getPublicExponent()))
                        + "\"},{\"kty\":\"EC\",\"kid\":\"skip\"}]}";
        Map<String, PublicKey> m =
                new GoogleTokenVerifierImpl(new ObjectMapper(), CLIENT).parseJwks(jwks);
        assertEquals(1, m.size());
        assertEquals(pub, m.get("abc"));
    }

    private static byte[] unsigned(BigInteger n) {
        byte[] b = n.toByteArray();
        return b[0] == 0 ? Arrays.copyOfRange(b, 1, b.length) : b;
    }
}

package com.shadowtools.features.platform.middleware.google.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwsHeader;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.LocatorAdapter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.Key;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Verifies Google identity credentials using cached signing keys. */
@Service
@Slf4j
public class GoogleTokenVerifierImpl implements GoogleTokenVerifier {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration JWKS_REQUEST_TIMEOUT = Duration.ofSeconds(8);
    private static final long ALLOWED_CLOCK_SKEW_SECONDS = 60;

    static final String JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
    private static final Pattern MAX_AGE = Pattern.compile("max-age=(\\d+)");
    private static final long DEFAULT_TTL_MS = 3_600_000L;
    private static final long MIN_REFRESH_MS = 60_000L;

    private final ObjectMapper mapper;
    private final String clientId;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();

    private volatile Map<String, PublicKey> keys = Map.of();
    private volatile long keysExpireAt = 0;
    private volatile long lastFetchAt = 0;

    public GoogleTokenVerifierImpl(
            ObjectMapper mapper, @Value("${app.oauth.google.client-id}") String clientId) {
        this.mapper = mapper;
        this.clientId = clientId.trim();
    }

    @Override
    public GoogleIdentity verify(String idToken) {
        if (clientId.isBlank()) {
            throw BusinessException.serviceUnavailable(
                    "Google sign-in is not configured on this server.", "GOOGLE_NOT_CONFIGURED");
        }
        if (idToken == null || idToken.isBlank()) throw invalid();
        Claims c;
        try {
            c =
                    Jwts.parser()
                            .keyLocator(
                                    new LocatorAdapter<Key>() {
                                        protected Key locate(JwsHeader header) {
                                            if (!"RS256".equals(header.getAlgorithm())
                                                    || header.getKeyId() == null)
                                                throw new IllegalArgumentException("bad header");
                                            PublicKey k = keyFor(header.getKeyId());
                                            if (k == null)
                                                throw new IllegalArgumentException(
                                                        "unknown key id");
                                            return k;
                                        }
                                    })
                            .clockSkewSeconds(ALLOWED_CLOCK_SKEW_SECONDS)
                            .build()
                            .parseSignedClaims(idToken)
                            .getPayload();
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Google token rejected: {}", e.getClass().getSimpleName());
            throw invalid();
        }
        String iss = c.getIssuer();
        if (!"https://accounts.google.com".equals(iss) && !"accounts.google.com".equals(iss))
            throw invalid();
        if (c.getAudience() == null || !c.getAudience().contains(clientId)) throw invalid();
        String sub = c.getSubject();
        String email = c.get("email", String.class);
        if (sub == null || sub.isBlank() || email == null || email.isBlank()) throw invalid();
        Object ev = c.get("email_verified");
        if (!(Boolean.TRUE.equals(ev) || "true".equalsIgnoreCase(String.valueOf(ev)))) {
            throw BusinessException.unauthorized(
                    "Your Google email address is not verified.", "GOOGLE_EMAIL_NOT_VERIFIED");
        }
        return new GoogleIdentity(
                sub, email, c.get("name", String.class), c.get("picture", String.class));
    }

    private static BusinessException invalid() {
        return BusinessException.unauthorized(
                "The Google sign-in token is invalid or has expired. Please try again.",
                "INVALID_GOOGLE_TOKEN");
    }

    private PublicKey keyFor(String kid) {
        long now = System.currentTimeMillis();
        PublicKey k = keys.get(kid);
        if (k != null && now < keysExpireAt) return k;
        // expired cache, or a key id we do not know (Google rotated keys): refetch, at most once a
        // minute
        if (now < keysExpireAt && now - lastFetchAt < MIN_REFRESH_MS) return k;
        synchronized (this) {
            if (System.currentTimeMillis() - lastFetchAt >= MIN_REFRESH_MS
                    || System.currentTimeMillis() >= keysExpireAt) refresh();
        }
        return keys.get(kid);
    }

    private void refresh() {
        lastFetchAt = System.currentTimeMillis();
        try {
            HttpResponse<String> res =
                    http.send(
                            HttpRequest.newBuilder(URI.create(JWKS_URL))
                                    .timeout(JWKS_REQUEST_TIMEOUT)
                                    .GET()
                                    .build(),
                            HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != HttpStatus.OK.value())
                throw new IllegalStateException("HTTP " + res.statusCode());
            long ttl =
                    res.headers()
                            .firstValue("Cache-Control")
                            .map(
                                    h -> {
                                        Matcher m = MAX_AGE.matcher(h);
                                        return m.find()
                                                ? Duration.ofSeconds(Long.parseLong(m.group(1)))
                                                        .toMillis()
                                                : DEFAULT_TTL_MS;
                                    })
                            .orElse(DEFAULT_TTL_MS);
            this.keys = parseJwks(res.body());
            this.keysExpireAt = System.currentTimeMillis() + Math.max(ttl, MIN_REFRESH_MS);
        } catch (Exception e) {
            if (keys.isEmpty()) {
                throw BusinessException.serviceUnavailable(
                        "Could not reach Google to verify the sign-in. Please try again.",
                        "GOOGLE_UNAVAILABLE");
            }
            log.warn("Google JWKS refresh failed, keeping cached keys: {}", e.getMessage());
        }
    }

    /** Parses a JWKS document into kid -> RSA public key (package-visible for tests). */
    Map<String, PublicKey> parseJwks(String json) throws Exception {
        Map<String, PublicKey> out = new HashMap<>();
        KeyFactory kf = KeyFactory.getInstance("RSA");
        Base64.Decoder dec = Base64.getUrlDecoder();
        for (JsonNode k : mapper.readTree(json).path("keys")) {
            if (!"RSA".equals(k.path("kty").asText()) || k.path("kid").asText("").isEmpty())
                continue;
            out.put(
                    k.path("kid").asText(),
                    kf.generatePublic(
                            new RSAPublicKeySpec(
                                    new BigInteger(1, dec.decode(k.path("n").asText())),
                                    new BigInteger(1, dec.decode(k.path("e").asText())))));
        }
        return out;
    }

    /** Test hook: installs keys as if they had just been fetched. */
    void useKeys(Map<String, PublicKey> k) {
        this.keys = k;
        this.keysExpireAt = System.currentTimeMillis() + DEFAULT_TTL_MS;
        this.lastFetchAt = System.currentTimeMillis();
    }
}

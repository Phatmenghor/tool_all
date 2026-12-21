package com.shadowtools.features.auth.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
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

/**
 * Checks Google ID tokens against Google's published signing keys (JWKS), cached in memory for the response's max-age (default 1 hour).
 * Signature (RS256 only), expiry, issuer, audience (= our client id), subject and a verified email are all required.
 */
public interface GoogleTokenVerifier {

    /** Verified claims of a Google ID token. */
    record GoogleIdentity(String sub, String email, String name, String picture) {}

    GoogleIdentity verify(String idToken);
}

package com.shadowtools.features.platform.middleware.google.service;

import lombok.Value;

/**
 * Checks Google ID tokens against Google's published signing keys (JWKS), cached in memory for the
 * response's max-age (default 1 hour). Signature (RS256 only), expiry, issuer, audience (= our
 * client id), subject and a verified email are all required.
 */
public interface GoogleTokenVerifier {

    /** Verified claims of a Google ID token. */
    @Value
    static class GoogleIdentity {
        String sub;
        String email;
        String name;
        String picture;
    }

    GoogleIdentity verify(String idToken);
}

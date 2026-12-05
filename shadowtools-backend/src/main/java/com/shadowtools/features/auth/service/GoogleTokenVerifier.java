package com.shadowtools.features.auth.service;

/** Verifies a Google Identity Services ID token. An interface so tests can replace it without any network call. */
public interface GoogleTokenVerifier {

    /** Verified claims of a Google ID token. */
    record GoogleIdentity(String sub, String email, String name, String picture) {}

    /**
     * @throws com.shadowtools.exception.BusinessException 401 for an invalid / expired / unverified token, 503 when Google sign-in is not configured
     *         or Google's keys cannot be fetched
     */
    GoogleIdentity verify(String idToken);
}

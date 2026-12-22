package com.shadowtools.free.features.auth.models;

/** Stored state of an API key; EXPIRED and EXPIRING_SOON are worked out from the expiry time. */
public enum ApiKeyState {
    ACTIVE,
    DISABLED,
    REVOKED
}

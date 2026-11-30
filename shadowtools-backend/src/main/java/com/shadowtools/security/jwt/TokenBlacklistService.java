package com.shadowtools.security.jwt;

public interface TokenBlacklistService {
    void blacklist(String token, long ttlMillis);
    boolean isBlacklisted(String token);
}

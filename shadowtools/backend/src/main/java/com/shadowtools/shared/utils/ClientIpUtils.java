package com.shadowtools.shared.utils;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Client address for quotas and rate limiting. Deliberately ignores X-Forwarded-For / X-Real-IP:
 * those headers are client-controlled and would let anyone dodge per-IP limits by sending a fresh
 * value on every request. Behind a reverse proxy, Tomcat's RemoteIpValve ({@code
 * server.forward-headers-strategy: native}, trusted internal proxies only) rewrites {@code
 * getRemoteAddr()} to the real client address, so this stays correct in production.
 */
public class ClientIpUtils {

    /** Returns the remote address resolved by the servlet container. */
    public static String getClientIp(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}

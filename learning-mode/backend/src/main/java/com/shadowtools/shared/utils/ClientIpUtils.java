package com.shadowtools.shared.utils;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Client address for quotas and rate limiting. Never reads X-Forwarded-For itself: that header is
 * client-controlled. {@link com.shadowtools.shared.web.TrustedProxyFilter} has already replaced
 * {@code getRemoteAddr()} with the forwarded client address when the request came from a proxy listed
 * in {@code app.trusted-proxies}.
 */
public class ClientIpUtils {

    /** Returns the remote address resolved by the servlet container. */
    public static String getClientIp(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}

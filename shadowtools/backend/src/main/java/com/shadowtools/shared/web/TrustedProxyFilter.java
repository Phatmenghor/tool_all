package com.shadowtools.shared.web;

import com.shadowtools.shared.constants.HeaderNames;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Applies X-Forwarded-For / X-Forwarded-Proto only when the request arrives from a configured proxy.
 * The client is the right-most address that is not itself such a proxy, so entries a client invents in
 * front of the real ones are never used.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
public class TrustedProxyFilter extends OncePerRequestFilter {
    private static final Pattern IPV4 =
            Pattern.compile("((25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1?\\d?\\d)");
    private static final Pattern IPV6 = Pattern.compile("[0-9a-fA-F.]*:[0-9a-fA-F:.]*");

    private final List<IpAddressMatcher> proxies;
    private final AtomicBoolean warned = new AtomicBoolean();

    /** An unreadable range stops the application at start instead of silently trusting nothing. */
    public TrustedProxyFilter(@Value("${app.trusted-proxies:}") String ranges) {
        proxies =
                Arrays.stream(ranges.split(","))
                        .map(String::trim)
                        .filter(range -> !range.isEmpty())
                        .map(IpAddressMatcher::new)
                        .toList();
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (!isProxy(request.getRemoteAddr())) {
            warnIfProxyNotListed(request);
            chain.doFilter(request, response);
            return;
        }
        String client = client(request);
        boolean https = "https".equalsIgnoreCase(request.getHeader(HeaderNames.FORWARDED_PROTO));
        chain.doFilter(
                new HttpServletRequestWrapper(request) {
                    @Override
                    public String getRemoteAddr() {
                        return client;
                    }

                    @Override
                    public String getRemoteHost() {
                        return client;
                    }

                    @Override
                    public boolean isSecure() {
                        return https || super.isSecure();
                    }

                    @Override
                    public String getScheme() {
                        return https ? "https" : super.getScheme();
                    }
                },
                response);
    }

    /** A forwarding private peer is most likely the reverse proxy, left out of TRUSTED_PROXIES: say so once. */
    private void warnIfProxyNotListed(HttpServletRequest request) {
        String peer = request.getRemoteAddr();
        if (request.getHeader(HeaderNames.FORWARDED_FOR) != null
                && isPrivate(peer)
                && warned.compareAndSet(false, true)) {
            log.warn(
                    "X-Forwarded-For from {} ignored: if that is your reverse proxy, add it to TRUSTED_PROXIES,"
                            + " or every visitor is recorded and rate limited as that address",
                    peer);
        }
    }

    private static boolean isPrivate(String address) {
        if (!isAddress(address)) return false;
        try {
            InetAddress parsed = InetAddress.getByName(address);
            return parsed.isSiteLocalAddress() || parsed.isLoopbackAddress();
        } catch (UnknownHostException invalid) {
            return false;
        }
    }

    private String client(HttpServletRequest request) {
        List<String> chain = new ArrayList<>();
        for (String header : Collections.list(request.getHeaders(HeaderNames.FORWARDED_FOR))) {
            chain.addAll(Arrays.asList(header.split(",")));
        }
        String client = request.getRemoteAddr();
        for (int i = chain.size() - 1; i >= 0 && isProxy(client); i--) {
            String previous = chain.get(i).trim();
            if (!isAddress(previous)) break;
            client = previous;
        }
        return client;
    }

    private boolean isProxy(String address) {
        return isAddress(address) && proxies.stream().anyMatch(proxy -> proxy.matches(address));
    }

    /** IP literals only: nothing here may trigger a name lookup. */
    private static boolean isAddress(String value) {
        if (value == null) return false;
        if (IPV4.matcher(value).matches()) return true;
        if (!IPV6.matcher(value).matches()) return false;
        try {
            InetAddress.getByName(value); // a string with a colon is only ever parsed as a literal
            return true;
        } catch (UnknownHostException invalid) {
            return false;
        }
    }
}

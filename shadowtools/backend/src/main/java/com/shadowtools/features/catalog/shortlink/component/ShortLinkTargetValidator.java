package com.shadowtools.features.catalog.shortlink.component;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Decides which URLs may become short links: http/https only, no credentials, no loopback,
 * private, link-local or otherwise non-public literal address, no {@code localhost} style name, and
 * never this service itself (a short link must not point back at a short link host).
 * Host and address rules are the scanner's {@link TargetGuard}; the port is left open because a
 * link is only stored, never fetched.
 */
@Component
public class ShortLinkTargetValidator {

    /** A refused URL; {@code reason} is a fixed code, never the URL. */
    public static final class Rejected extends RuntimeException {
        private static final long serialVersionUID = 1L;
        private final String reason;

        public Rejected(String reason) {
            super(reason, null, false, false);
            this.reason = reason;
        }

        public String reason() {
            return reason;
        }
    }

    public static final int MAX_LENGTH = 2048;

    private final TargetGuard guard;
    private final Set<String> selfHosts = new HashSet<>();

    public ShortLinkTargetValidator(
            TargetGuard guard,
            AppProperties app,
            @Value("${app.short-links.self-hosts:}") String extraSelfHosts) {
        this.guard = guard;
        addSelf(hostOf(app.getSite().getPublicUrl()));
        for (String h : extraSelfHosts.split(",")) addSelf(h.strip());
    }

    private void addSelf(String host) {
        if (host == null || host.isBlank()) return;
        String h = host.toLowerCase(Locale.ROOT);
        selfHosts.add(h.startsWith("www.") ? h.substring(4) : h);
    }

    private static String hostOf(String url) {
        try {
            return URI.create(url).getHost();
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Returns the URL to store (trimmed) or throws {@link Rejected}. */
    public String validate(String raw) {
        if (raw == null) throw new Rejected("EMPTY");
        String url = raw.strip();
        if (url.isEmpty()) throw new Rejected("EMPTY");
        if (url.length() > MAX_LENGTH) throw new Rejected("TOO_LONG");
        for (int i = 0; i < url.length(); i++) {
            char c = url.charAt(i);
            if (c <= 0x20 || c == 0x7f || c == '\\') throw new Rejected("ILLEGAL_CHARACTER");
        }
        int colon = url.indexOf(':');
        if (colon <= 0) throw new Rejected("MISSING_SCHEME");
        String scheme = url.substring(0, colon).toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https")) throw new Rejected("SCHEME_NOT_ALLOWED");
        if (!url.startsWith("://", colon)) throw new Rejected("MISSING_SCHEME");
        String rest = url.substring(colon + 3);
        int end = rest.length();
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c == '/' || c == '?' || c == '#') {
                end = i;
                break;
            }
        }
        String authority = rest.substring(0, end);
        if (authority.isEmpty()) throw new Rejected("EMPTY_HOST");
        if (authority.indexOf('@') >= 0) throw new Rejected("CREDENTIALS_NOT_ALLOWED");

        String hostText = authority;
        String portText = null;
        if (authority.startsWith("[")) {
            int close = authority.indexOf(']');
            if (close < 0) throw new Rejected("BAD_HOST");
            hostText = authority.substring(0, close + 1);
            String after = authority.substring(close + 1);
            if (!after.isEmpty()) {
                if (!after.startsWith(":")) throw new Rejected("BAD_HOST");
                portText = after.substring(1);
            }
        } else {
            int c = authority.lastIndexOf(':');
            if (c >= 0) {
                hostText = authority.substring(0, c);
                portText = authority.substring(c + 1);
                if (hostText.indexOf(':') >= 0) throw new Rejected("BAD_HOST");
            }
        }
        if (portText != null) {
            if (portText.isEmpty() || portText.length() > 5 || !portText.chars().allMatch(ch -> ch >= '0' && ch <= '9')) {
                throw new Rejected("BAD_PORT");
            }
            int port = Integer.parseInt(portText);
            if (port < 1 || port > 65535) throw new Rejected("BAD_PORT");
        }
        TargetGuard.NormalizedHost host;
        try {
            host = guard.normalizeHost(hostText);
        } catch (ScanTargetException e) {
            throw new Rejected(e.kind() == ScanTargetException.Kind.BLOCKED ? "TARGET_NOT_ALLOWED" : "BAD_HOST");
        }
        String name = host.name();
        if (name.startsWith("www.")) name = name.substring(4);
        if (host.literal() == null && selfHosts.contains(name)) throw new Rejected("LOOP");
        return url;
    }
}

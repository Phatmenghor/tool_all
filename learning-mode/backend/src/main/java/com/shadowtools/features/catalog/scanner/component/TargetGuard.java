package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.net.IDN;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The SSRF gate. Every URL, host and redirect target goes through here before any socket is
 * opened: scheme and port allow-lists, strict host normalisation, our own name resolution, and a
 * public-address-only policy. The addresses it returns are the only ones the scanner connects to.
 */
@Component
@RequiredArgsConstructor
public class TargetGuard {

    /** A URL that passed syntax checks (not yet resolved). */
    public record ParsedUrl(
            boolean https, NormalizedHost host, int port, String pathAndQuery) {

        public String scheme() {
            return https ? "https" : "http";
        }

        /** Value for the Host header (port omitted when it is the scheme default). */
        public String hostHeader() {
            String h = host.literal() != null && host.literal().getAddress().length == 16
                    ? "[" + host.name() + "]" : host.name();
            boolean isDefault = port == (https ? 443 : 80);
            return isDefault ? h : h + ":" + port;
        }

        /** Canonical URL used for the report and for resolving relative redirects. */
        public String toUrl() {
            return scheme() + "://" + hostHeader() + pathAndQuery;
        }
    }

    /** ASCII lower-case host name, or an IP literal (then {@code literal} is set). */
    public record NormalizedHost(String name, InetAddress literal) {}

    /** Validated addresses, in connect order (IPv4 first), and the time resolution took. */
    public record Resolved(List<InetAddress> addresses, long dnsMillis) {}

    private static final Pattern LABEL = Pattern.compile("[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?");
    private static final Pattern DOTTED_QUAD = Pattern.compile("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}");
    private static final Pattern NUMBER_PART = Pattern.compile("0[xX][0-9a-fA-F]*|[0-9]+");
    private static final Pattern IPV6_CHARS = Pattern.compile("[0-9a-fA-F:.]+");
    private static final Pattern SCHEME = Pattern.compile("^[A-Za-z][A-Za-z0-9+.-]*");

    private static final Set<String> BLOCKED_NAMES =
            Set.of("localhost", "metadata.google.internal", "metadata", "instance-data");
    private static final List<String> BLOCKED_SUFFIXES =
            List.of(
                    ".localhost", ".local", ".localdomain", ".internal", ".lan", ".home.arpa",
                    ".intranet", ".corp", ".private", ".in-addr.arpa", ".ip6.arpa");

    private final ScannerProperties properties;
    private final HostResolver resolver;

    /** Name lookups run here so a slow system resolver cannot hold a scan past its DNS timeout. */
    private final java.util.concurrent.ExecutorService lookupPool =
            new java.util.concurrent.ThreadPoolExecutor(
                    0, 32, 10, java.util.concurrent.TimeUnit.SECONDS,
                    new java.util.concurrent.SynchronousQueue<>(),
                    r -> {
                        Thread t = new Thread(r, "scanner-dns");
                        t.setDaemon(true);
                        return t;
                    });

    // ─── URL ────────────────────────────────────────────────────────────────

    public ParsedUrl parseUrl(String raw) {
        if (raw == null) throw ScanTargetException.invalid("EMPTY");
        String url = raw.strip();
        if (url.isEmpty() || url.length() > 2048) throw ScanTargetException.invalid("LENGTH");
        for (int i = 0; i < url.length(); i++) {
            char c = url.charAt(i);
            if (c <= 0x20 || c == 0x7f || c == '\\') {
                throw ScanTargetException.invalid("ILLEGAL_CHARACTER");
            }
        }
        var m = SCHEME.matcher(url);
        if (!m.find() || url.length() <= m.end() || url.charAt(m.end()) != ':') {
            throw ScanTargetException.invalid("MISSING_SCHEME");
        }
        String scheme = m.group().toLowerCase(Locale.ROOT);
        boolean https = scheme.equals("https");
        if (!https && !scheme.equals("http")) {
            throw ScanTargetException.blocked("SCHEME_NOT_ALLOWED");
        }
        String rest = url.substring(m.end());
        if (!rest.startsWith("://")) throw ScanTargetException.invalid("MISSING_SCHEME");
        rest = rest.substring(3);

        int authEnd = rest.length();
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c == '/' || c == '?' || c == '#') {
                authEnd = i;
                break;
            }
        }
        String authority = rest.substring(0, authEnd);
        String remainder = rest.substring(authEnd);
        if (authority.isEmpty()) throw ScanTargetException.invalid("EMPTY_HOST");
        if (authority.indexOf('@') >= 0) throw ScanTargetException.blocked("CREDENTIALS_NOT_ALLOWED");

        String hostText;
        String portText = null;
        if (authority.startsWith("[")) {
            int close = authority.indexOf(']');
            if (close < 0) throw ScanTargetException.invalid("BAD_HOST");
            hostText = authority.substring(0, close + 1);
            String after = authority.substring(close + 1);
            if (!after.isEmpty()) {
                if (!after.startsWith(":")) throw ScanTargetException.invalid("BAD_HOST");
                portText = after.substring(1);
            }
        } else {
            int colon = authority.lastIndexOf(':');
            if (colon >= 0) {
                hostText = authority.substring(0, colon);
                portText = authority.substring(colon + 1);
                if (hostText.indexOf(':') >= 0) throw ScanTargetException.invalid("BAD_HOST");
            } else {
                hostText = authority;
            }
        }
        int port = https ? 443 : 80;
        if (portText != null) {
            if (portText.isEmpty() || portText.length() > 5 || !portText.chars().allMatch(c -> c >= '0' && c <= '9')) {
                throw ScanTargetException.invalid("BAD_PORT");
            }
            port = Integer.parseInt(portText);
            if (port < 1 || port > 65535) throw ScanTargetException.invalid("BAD_PORT");
        }
        NormalizedHost host = normalizeHost(hostText);
        if (!exempt(host)) requirePort(port, properties.getHttpPorts());

        int hash = remainder.indexOf('#');
        if (hash >= 0) remainder = remainder.substring(0, hash);
        if (remainder.isEmpty()) remainder = "/";
        else if (remainder.startsWith("?")) remainder = "/" + remainder;
        return new ParsedUrl(https, host, port, encodeNonAscii(remainder));
    }

    private static String encodeNonAscii(String s) {
        StringBuilder out = null;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c < 0x80) {
                if (out != null) out.append(c);
                continue;
            }
            if (out == null) out = new StringBuilder(s.substring(0, i));
            int cp = s.codePointAt(i);
            if (Character.isSupplementaryCodePoint(cp)) i++;
            for (byte b : new String(Character.toChars(cp)).getBytes(StandardCharsets.UTF_8)) {
                out.append('%').append(String.format("%02X", b & 0xFF));
            }
        }
        return out == null ? s : out.toString();
    }

    private void requirePort(int port, List<Integer> allowed) {
        if (!allowed.contains(port)) throw ScanTargetException.blocked("PORT_NOT_ALLOWED");
    }

    public void requireTlsPort(NormalizedHost host, int port) {
        if (!exempt(host)) requirePort(port, properties.getTlsPorts());
    }

    /** Test-only exemption by exact host name; never matches an IP literal. */
    private boolean exempt(NormalizedHost host) {
        return host.literal() == null && properties.getTestAllowedHosts().contains(host.name());
    }

    // ─── Host ───────────────────────────────────────────────────────────────

    /**
     * Normalises a host: bracketed IPv6 and canonical dotted IPv4 become literals, every other
     * numeric form is refused, names are IDN-converted, lower-cased and checked against the name
     * block list.
     */
    public NormalizedHost normalizeHost(String raw) {
        if (raw == null) throw ScanTargetException.invalid("EMPTY_HOST");
        String host = raw.strip();
        if (host.isEmpty() || host.length() > 300) throw ScanTargetException.invalid("EMPTY_HOST");

        if (host.startsWith("[") || host.contains(":")) {
            if (!host.startsWith("[") || !host.endsWith("]")) {
                throw ScanTargetException.invalid("BAD_HOST");
            }
            String inner = host.substring(1, host.length() - 1);
            if (inner.contains("%")) throw ScanTargetException.blocked("ADDRESS_FORM_NOT_ALLOWED");
            if (!inner.contains(":") || !IPV6_CHARS.matcher(inner).matches()) {
                throw ScanTargetException.invalid("BAD_HOST");
            }
            try {
                InetAddress literal = InetAddress.getByName(inner); // a literal: no DNS involved
                return checkedLiteral(literal);
            } catch (UnknownHostException e) {
                throw ScanTargetException.invalid("BAD_HOST");
            }
        }

        String ascii;
        try {
            // IDNA maps full-width dots and digits too, so numeric tricks surface before the checks below.
            ascii = IDN.toASCII(host, IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            throw ScanTargetException.invalid("BAD_HOST");
        }
        if (ascii.endsWith(".")) ascii = ascii.substring(0, ascii.length() - 1);
        if (ascii.isEmpty() || ascii.length() > 253 || ascii.endsWith(".")) {
            throw ScanTargetException.invalid("BAD_HOST");
        }

        if (DOTTED_QUAD.matcher(ascii).matches()) {
            String[] parts = ascii.split("\\.");
            byte[] b = new byte[4];
            for (int i = 0; i < 4; i++) {
                int v = Integer.parseInt(parts[i]);
                if (v > 255) throw ScanTargetException.invalid("BAD_HOST");
                b[i] = (byte) v;
            }
            try {
                return checkedLiteral(InetAddress.getByAddress(b));
            } catch (UnknownHostException e) {
                throw ScanTargetException.invalid("BAD_HOST");
            }
        }
        String[] labels = ascii.split("\\.", -1);
        boolean allNumbers = labels.length <= 4;
        for (String label : labels) {
            if (!NUMBER_PART.matcher(label).matches()) allNumbers = false;
        }
        if (allNumbers) throw ScanTargetException.blocked("ADDRESS_FORM_NOT_ALLOWED");
        for (String label : labels) {
            if (!LABEL.matcher(label).matches()) throw ScanTargetException.invalid("BAD_HOST");
        }
        if (!properties.getTestAllowedHosts().contains(ascii)) {
            if (labels.length < 2) throw ScanTargetException.blocked("HOSTNAME_BLOCKED");
            if (BLOCKED_NAMES.contains(ascii)) throw ScanTargetException.blocked("HOSTNAME_BLOCKED");
            for (String suffix : BLOCKED_SUFFIXES) {
                if (ascii.endsWith(suffix)) throw ScanTargetException.blocked("HOSTNAME_BLOCKED");
            }
            if (NUMBER_PART.matcher(labels[labels.length - 1]).matches()) {
                throw ScanTargetException.blocked("ADDRESS_FORM_NOT_ALLOWED");
            }
        }
        return new NormalizedHost(ascii, null);
    }

    private NormalizedHost checkedLiteral(InetAddress literal) {
        if (IpPolicy.isBlocked(literal)) {
            throw ScanTargetException.blocked("ADDRESS_BLOCKED");
        }
        return new NormalizedHost(literal.getHostAddress(), literal);
    }

    // ─── Resolution ─────────────────────────────────────────────────────────

    private InetAddress[] lookup(String name) throws UnknownHostException {
        java.util.concurrent.Future<InetAddress[]> future;
        try {
            future = lookupPool.submit(() -> resolver.resolve(name));
        } catch (java.util.concurrent.RejectedExecutionException busy) {
            throw new UnknownHostException();
        }
        try {
            return future.get(properties.getDnsTimeoutMs(), java.util.concurrent.TimeUnit.MILLISECONDS);
        } catch (java.util.concurrent.ExecutionException failed) {
            if (failed.getCause() instanceof UnknownHostException unknown) throw unknown;
            throw new UnknownHostException();
        } catch (java.util.concurrent.TimeoutException | InterruptedException slow) {
            future.cancel(true);
            if (slow instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new UnknownHostException();
        }
    }

    /**
     * Resolves once and returns only validated addresses. If any returned address is not public,
     * the whole target is refused (a mixed answer is a rebinding signal). The caller connects to
     * these addresses directly and never resolves the name again.
     */
    public Resolved resolve(NormalizedHost host) throws UnknownHostException {
        long start = System.nanoTime();
        InetAddress[] found =
                host.literal() != null ? new InetAddress[] {host.literal()} : lookup(host.name());
        if (found == null || found.length == 0) throw new UnknownHostException();
        Set<InetAddress> unique = new LinkedHashSet<>(List.of(found));
        for (InetAddress a : unique) {
            if (!exempt(host) && IpPolicy.isBlocked(a)) {
                throw ScanTargetException.blocked("ADDRESS_BLOCKED");
            }
        }
        List<InetAddress> ordered = new ArrayList<>();
        unique.stream().filter(a -> a.getAddress().length == 4).forEach(ordered::add);
        unique.stream().filter(a -> a.getAddress().length != 4).forEach(ordered::add);
        long ms = (System.nanoTime() - start) / 1_000_000;
        return new Resolved(List.copyOf(ordered), ms);
    }
}

package com.shadowtools.features.catalog.scanner.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient.HopResult;
import com.shadowtools.features.catalog.scanner.component.ScanExecutor;
import com.shadowtools.features.catalog.scanner.component.ScanMetrics;
import com.shadowtools.features.catalog.scanner.component.ScanSession;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.ParsedUrl;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.Resolved;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.dto.request.RdapScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.RdapScanResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.net.IDN;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Looks a domain up in RDAP through the fixed host rdap.org and keeps only public registration
 * facts. Every hop goes through the scanner's pinned client and guard, so a redirect to a
 * non-public address is never followed. Contact data in the answer is never read.
 */
@Service
@RequiredArgsConstructor
public class RdapScanService {

    static final String RDAP_HOST = "rdap.org";
    static final String NOT_FOUND_NOTE =
            "Not found in RDAP (likely unregistered; not a guarantee).";

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern LABEL = Pattern.compile("[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?");
    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}[T0-9:.+\\-Zz ]{0,40}");
    private static final int MAX_LIST = 50;

    private final TargetGuard guard;
    private final PinnedHttpClient client;
    private final ScanExecutor executor;
    private final ScanMetrics metrics;
    private final ScannerProperties properties;

    public RdapScanResponse scan(RdapScanRequest request) {
        String domain = normalizeDomain(request.getDomain());
        RdapScanResponse response =
                executor.run(
                        properties.getHttpDeadlineMs(),
                        session -> run(session, domain),
                        () -> empty("TIMEOUT", domain, 0, properties.getHttpDeadlineMs()));
        metrics.count("rdap", response.outcome());
        return response;
    }

    /** ASCII (IDN converted) lower-case registrable-looking name; refuses IPs, URLs and ports. */
    static String normalizeDomain(String raw) {
        if (raw == null) throw invalid("EMPTY");
        String text = raw.strip();
        if (text.isEmpty()) throw invalid("EMPTY");
        if (text.length() > 300) throw invalid("TOO_LONG");
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c <= 0x20 || c == 0x7f || c == '/' || c == '\\' || c == ':' || c == '@' || c == '?'
                    || c == '#' || c == '[' || c == ']' || c == '%' || c == '*' || c == '_') {
                throw invalid("NOT_A_HOSTNAME");
            }
        }
        String ascii;
        try {
            ascii = IDN.toASCII(text, IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            throw invalid("BAD_HOSTNAME");
        }
        if (ascii.endsWith(".")) ascii = ascii.substring(0, ascii.length() - 1);
        if (ascii.isEmpty() || ascii.length() > 253) throw invalid("BAD_HOSTNAME");
        String[] labels = ascii.split("\\.", -1);
        if (labels.length < 2) throw invalid("NEEDS_TLD");
        for (String label : labels) if (!LABEL.matcher(label).matches()) throw invalid("BAD_HOSTNAME");
        // IP addresses (and numeric spellings of them) are not domains.
        if (labels[labels.length - 1].chars().allMatch(c -> (c >= '0' && c <= '9'))
                || labels[labels.length - 1].matches("0[xX][0-9a-fA-F]*")) {
            throw invalid("IP_ADDRESS");
        }
        return ascii;
    }

    private static BusinessException invalid(String reason) {
        return BusinessException.of(
                "That domain is not valid.", HttpStatus.BAD_REQUEST, "INVALID_TARGET", Map.of("reason", reason));
    }

    // ─── Lookup ─────────────────────────────────────────────────────────────

    private RdapScanResponse run(ScanSession session, String domain) {
        long started = System.nanoTime();
        ParsedUrl current;
        try {
            current = guard.parseUrl("https://" + RDAP_HOST + "/domain/" + domain);
        } catch (ScanTargetException e) {
            throw e.toBusinessException();
        }
        Map<String, String> headers = Map.of("Accept", "application/rdap+json, application/json");
        int maxRedirects = properties.getMaxRedirects();
        HopResult last = null;
        int redirects = 0;
        for (int hop = 0; ; hop++) {
            Resolved resolved;
            try {
                resolved = guard.resolve(current.host());
            } catch (UnknownHostException e) {
                return done("CONNECT_FAILED", domain, redirects, started);
            } catch (ScanTargetException blocked) {
                return done("REDIRECT_BLOCKED", domain, redirects, started);
            }
            last = client.fetch(session, current, resolved, "GET", headers, true, properties.getMaxBodyBytes());
            if (last.error() != null) {
                return done("TIMEOUT".equals(last.error()) ? "TIMEOUT" : "CONNECT_FAILED", domain, redirects, started);
            }
            Integer status = last.status();
            boolean redirect = status != null && (status == 301 || status == 302 || status == 303 || status == 307 || status == 308);
            if (!redirect) break;
            String location = last.header("location");
            if (location == null || location.isBlank() || hop >= maxRedirects) {
                return done("INVALID_RESPONSE", domain, redirects, started);
            }
            ParsedUrl next;
            try {
                next = guard.parseUrl(URI.create(current.toUrl()).resolve(location.strip()).toString());
            } catch (IllegalArgumentException invalidLocation) {
                return done("INVALID_RESPONSE", domain, redirects, started);
            } catch (ScanTargetException blocked) {
                return done("REDIRECT_BLOCKED", domain, redirects, started);
            }
            if (!next.https() || next.port() != 443) return done("REDIRECT_BLOCKED", domain, redirects, started);
            current = next;
            redirects++;
        }
        return interpret(last, domain, redirects, started);
    }

    private RdapScanResponse interpret(HopResult r, String domain, int redirects, long started) {
        int status = r.status() == null ? 0 : r.status();
        if (status == 404) {
            return new RdapScanResponse(
                    "NOT_FOUND", domain, unicode(domain), "NOT_FOUND", null, List.of(), null, null, null,
                    List.of(), null, NOT_FOUND_NOTE, RDAP_HOST, redirects, ms(started));
        }
        if (status == 429) return done("RATE_LIMITED", domain, redirects, started);
        if (status < 200 || status >= 300) return done("UPSTREAM_ERROR", domain, redirects, started);
        if (r.bodyTruncated()) return done("TOO_LARGE", domain, redirects, started);
        if (r.bodySample() == null || r.bodySample().length == 0) return done("INVALID_RESPONSE", domain, redirects, started);
        JsonNode root;
        try {
            root = JSON.readTree(new String(r.bodySample(), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return done("INVALID_RESPONSE", domain, redirects, started);
        }
        if (root == null || !root.isObject()) return done("INVALID_RESPONSE", domain, redirects, started);
        return trim(root, domain, redirects, started);
    }

    /** Reads only the allow-listed public fields; nothing else of the document is copied. */
    static RdapScanResponse trim(JsonNode root, String domain, int redirects, long started) {
        List<String> statuses = textList(root.path("status"), 40, 64);
        String created = null, updated = null, expires = null;
        for (JsonNode event : root.path("events")) {
            String action = text(event.path("eventAction"), 40);
            String date = date(event.path("eventDate"));
            if (action == null || date == null) continue;
            switch (action.toLowerCase(Locale.ROOT)) {
                case "registration" -> created = created == null ? date : created;
                case "last changed" -> updated = updated == null ? date : updated;
                case "expiration" -> expires = expires == null ? date : expires;
                default -> { }
            }
        }
        List<String> servers = new ArrayList<>();
        for (JsonNode ns : root.path("nameservers")) {
            String name = text(ns.path("ldhName"), 253);
            if (name != null && servers.size() < MAX_LIST) servers.add(name.toLowerCase(Locale.ROOT));
        }
        Boolean dnssec = root.path("secureDNS").path("delegationSigned").isBoolean()
                ? root.path("secureDNS").path("delegationSigned").asBoolean() : null;
        return new RdapScanResponse(
                "OK", domain, unicode(domain), "REGISTERED", registrar(root), statuses, created, updated,
                expires, List.copyOf(servers), dnssec, null, RDAP_HOST, redirects, ms(started));
    }

    /**
     * The registrar's organisation name only: the formatted-name field of the entity whose role is
     * registrar. Registrant, administrative, technical and abuse entities are never read.
     */
    private static String registrar(JsonNode root) {
        for (JsonNode entity : root.path("entities")) {
            boolean isRegistrar = false;
            for (JsonNode role : entity.path("roles")) {
                if ("registrar".equalsIgnoreCase(role.asText(""))) isRegistrar = true;
            }
            if (!isRegistrar) continue;
            JsonNode props = entity.path("vcardArray").path(1);
            if (props.isArray()) {
                for (JsonNode p : props) {
                    if (p.isArray() && p.size() >= 4 && "fn".equalsIgnoreCase(p.get(0).asText(""))) {
                        String name = text(p.get(3), 200);
                        if (name != null) return name;
                    }
                }
            }
        }
        return null;
    }

    private static List<String> textList(JsonNode array, int maxItems, int maxLen) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : array) {
            String t = text(n, maxLen);
            if (t != null && out.size() < maxItems) out.add(t);
        }
        return List.copyOf(out);
    }

    private static String text(JsonNode n, int max) {
        if (n == null || !n.isTextual()) return null;
        String t = n.asText().strip();
        if (t.isEmpty()) return null;
        StringBuilder sb = new StringBuilder();
        t.codePoints().filter(c -> c >= 0x20 && c != 0x7f).limit(max).forEach(sb::appendCodePoint);
        return sb.length() == 0 ? null : sb.toString();
    }

    private static String date(JsonNode n) {
        String t = text(n, 48);
        return t != null && DATE.matcher(t).matches() ? t : null;
    }

    private static String unicode(String ascii) {
        try {
            return IDN.toUnicode(ascii);
        } catch (RuntimeException e) {
            return ascii;
        }
    }

    private RdapScanResponse done(String outcome, String domain, int redirects, long started) {
        return empty(outcome, domain, redirects, ms(started));
    }

    private static RdapScanResponse empty(String outcome, String domain, int redirects, long totalMs) {
        return new RdapScanResponse(
                outcome, domain, unicode(domain), "UNKNOWN", null, List.of(), null, null, null, List.of(),
                null, null, RDAP_HOST, redirects, totalMs);
    }

    private static long ms(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000L;
    }
}

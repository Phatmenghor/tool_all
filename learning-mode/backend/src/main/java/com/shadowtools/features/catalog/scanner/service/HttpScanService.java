package com.shadowtools.features.catalog.scanner.service;

import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient.HopResult;
import com.shadowtools.features.catalog.scanner.component.ScanExecutor;
import com.shadowtools.features.catalog.scanner.component.ScanMetrics;
import com.shadowtools.features.catalog.scanner.component.ScanSession;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.ParsedUrl;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.Resolved;
import com.shadowtools.features.catalog.scanner.component.TlsProbe;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.dto.request.HttpScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse.Hop;
import com.shadowtools.features.catalog.scanner.dto.response.ScanTiming;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Fetches a public URL and reports the response, the redirect chain and timings. */
@Service
@RequiredArgsConstructor
public class HttpScanService {

    private static final Pattern H3 = Pattern.compile("(^|[\\s,;])h3(-\\d+)?\\s*=");
    private static final ScanTiming NO_TIMING = new ScanTiming(0, 0, 0, 0, 0);

    private final TargetGuard guard;
    private final PinnedHttpClient client;
    private final TlsProbe tlsProbe;
    private final ScanExecutor executor;
    private final ScanMetrics metrics;
    private final ScannerProperties properties;

    public HttpScanResponse scan(HttpScanRequest request) {
        try {
            ParsedUrl first = guard.parseUrl(request.getUrl()); // syntax and static checks only
            HttpScanResponse response =
                    executor.run(
                            properties.getHttpDeadlineMs(),
                            session -> run(session, first, request),
                            () -> timeoutResponse());
            metrics.count("http", response.outcome());
            return response;
        } catch (ScanTargetException blocked) {
            metrics.count("http", blocked.kind() == ScanTargetException.Kind.BLOCKED ? "BLOCKED" : "INVALID");
            throw blocked.toBusinessException();
        }
    }

    private HttpScanResponse run(ScanSession session, ParsedUrl first, HttpScanRequest request) {
        long started = System.nanoTime();
        String method = request.getMethod() == null ? "GET" : request.getMethod().toUpperCase(Locale.ROOT);
        boolean follow = !Boolean.FALSE.equals(request.getFollowRedirects());
        int maxRedirects = follow ? Math.min(request.getMaxRedirects() == null ? 5 : request.getMaxRedirects(), properties.getMaxRedirects()) : 0;
        boolean wantBody = Boolean.TRUE.equals(request.getIncludeBody());
        int sampleLimit = wantBody ? (request.getBodyLimit() == null ? 1024 : request.getBodyLimit()) : 0;
        Map<String, String> headers = request.getHeaders() == null ? Map.of() : new LinkedHashMap<>(request.getHeaders());

        List<Hop> hops = new ArrayList<>();
        ParsedUrl current = first;
        String outcome = "OK";
        HopResult last = null;
        ParsedUrl lastUrl = null;
        Resolved lastResolved = null;

        for (int i = 0; ; i++) {
            Resolved resolved;
            try {
                resolved = guard.resolve(current.host());
            } catch (UnknownHostException e) {
                hops.add(failedHop(i, current, method, "DNS_FAILED", false, null));
                outcome = "DNS_FAILED";
                break;
            } catch (ScanTargetException blocked) {
                if (i == 0) throw blocked;
                hops.add(failedHop(i, current, method, null, true, blocked.reason()));
                outcome = "REDIRECT_BLOCKED";
                break;
            }
            HopResult r = client.fetch(session, current, resolved, method, headers, follow, sampleLimit);
            Hop hop = toHop(i, current, method, r);
            hops.add(hop);
            if (r.error() != null) {
                outcome = r.error();
                break;
            }
            last = r;
            lastUrl = current;
            lastResolved = resolved;
            if (!follow || !isRedirect(r.status())) break;
            String location = r.header("location");
            if (location == null || location.isBlank()) {
                outcome = "REDIRECT_INVALID";
                break;
            }
            if (i >= maxRedirects) {
                outcome = "TOO_MANY_REDIRECTS";
                break;
            }
            String next;
            try {
                next = URI.create(current.toUrl()).resolve(location.strip()).toString();
            } catch (IllegalArgumentException e) {
                outcome = "REDIRECT_INVALID";
                break;
            }
            try {
                current = guard.parseUrl(next);
            } catch (ScanTargetException e) {
                hops.add(blockedUrlHop(i + 1, next, method, e));
                outcome = e.kind() == ScanTargetException.Kind.BLOCKED ? "REDIRECT_BLOCKED" : "REDIRECT_INVALID";
                break;
            }
        }

        Boolean http2 = null;
        if (last != null && lastUrl.https() && !session.expired()) {
            http2 = probeHttp2(session, lastUrl, lastResolved);
        }
        return build(outcome, last, lastUrl, hops, http2, wantBody, started);
    }

    private Boolean probeHttp2(ScanSession session, ParsedUrl url, Resolved resolved) {
        try {
            TlsProbe.Handshake h =
                    tlsProbe.handshake(
                            session, resolved.addresses(), url.host().name(), url.port(),
                            null, null, new String[] {"h2", "http/1.1"}, null);
            return "h2".equals(h.alpn());
        } catch (Exception e) {
            return null;
        }
    }

    private HttpScanResponse build(
            String outcome, HopResult last, ParsedUrl lastUrl, List<Hop> hops, Boolean http2,
            boolean wantBody, long started) {
        long total = (System.nanoTime() - started) / 1_000_000L;
        int redirects = Math.max(0, hops.size() - 1);
        if (last == null) {
            return new HttpScanResponse(
                    outcome, null, null, null, "HTTP/1.1", null, false, null, null, null, List.of(),
                    null, null, null, 0, false, null,
                    hops.isEmpty() ? NO_TIMING : hops.get(hops.size() - 1).timing(),
                    0, hops, total, limits());
        }
        String encoding = last.header("content-encoding");
        String altSvc = joined(last, "alt-svc");
        boolean h3 = altSvc != null && H3.matcher(altSvc).find();
        String sample = null;
        boolean identity = encoding == null || encoding.isBlank() || encoding.trim().equalsIgnoreCase("identity");
        if (wantBody && last.bodySample() != null && identity) {
            sample = new String(last.bodySample(), StandardCharsets.UTF_8);
        }
        List<HttpScanResponse.Header> headers =
                last.headers().stream().map(h -> new HttpScanResponse.Header(h.name(), h.value())).toList();
        return new HttpScanResponse(
                outcome,
                lastUrl.toUrl(),
                last.status(),
                last.statusText(),
                "HTTP/1.1",
                http2,
                h3,
                altSvc,
                last.remoteAddress(),
                last.tlsProtocol(),
                headers,
                last.header("content-type"),
                encoding,
                last.contentLength() >= 0 ? last.contentLength() : null,
                last.bodyBytes(),
                last.bodyTruncated(),
                sample,
                timing(last.timing()),
                redirects,
                hops,
                total,
                limits());
    }

    private HttpScanResponse.Limits limits() {
        return new HttpScanResponse.Limits(properties.getMaxBodyBytes(), properties.getHttpDeadlineMs());
    }

    private HttpScanResponse timeoutResponse() {
        return new HttpScanResponse(
                "TIMEOUT", null, null, null, "HTTP/1.1", null, false, null, null, null, List.of(),
                null, null, null, 0, false, null, NO_TIMING, 0, List.of(),
                properties.getHttpDeadlineMs(), limits());
    }

    private static String joined(HopResult r, String name) {
        List<String> values = new ArrayList<>();
        for (PinnedHttpClient.Header h : r.headers()) if (h.name().equalsIgnoreCase(name)) values.add(h.value());
        if (values.isEmpty()) return null;
        String s = String.join(", ", values);
        return s.length() > 512 ? s.substring(0, 512) : s;
    }

    private static boolean isRedirect(Integer status) {
        return status != null && (status == 301 || status == 302 || status == 303 || status == 307 || status == 308);
    }

    private static ScanTiming timing(PinnedHttpClient.Timing t) {
        return new ScanTiming(t.dnsMs(), t.connectMs(), t.tlsMs(), t.ttfbMs(), t.totalMs());
    }

    private static Hop toHop(int index, ParsedUrl url, String method, HopResult r) {
        String location = r.header("location");
        if (location != null && location.length() > 2048) location = location.substring(0, 2048);
        return new Hop(index, url.toUrl(), method, r.status(), location, r.remoteAddress(),
                r.tlsProtocol(), false, null, r.error(), timing(r.timing()));
    }

    private static Hop failedHop(int index, ParsedUrl url, String method, String error, boolean blocked, String reason) {
        return new Hop(index, url.toUrl(), method, null, null, null, null, blocked, reason, error, NO_TIMING);
    }

    private static Hop blockedUrlHop(int index, String rawUrl, String method, ScanTargetException e) {
        String shown = rawUrl.length() > 2048 ? rawUrl.substring(0, 2048) : rawUrl;
        boolean blocked = e.kind() == ScanTargetException.Kind.BLOCKED;
        return new Hop(index, shown, method, null, null, null, null, blocked, e.reason(), blocked ? null : "REDIRECT_INVALID", NO_TIMING);
    }
}

package com.shadowtools.features.catalog.scanner.service;

import com.shadowtools.features.catalog.scanner.component.CertificateInspector;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient;
import com.shadowtools.features.catalog.scanner.component.RecordingTrustManager;
import com.shadowtools.features.catalog.scanner.component.ScanExecutor;
import com.shadowtools.features.catalog.scanner.component.ScanMetrics;
import com.shadowtools.features.catalog.scanner.component.ScanSession;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.NormalizedHost;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.ParsedUrl;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.Resolved;
import com.shadowtools.features.catalog.scanner.component.TlsProbe;
import com.shadowtools.features.catalog.scanner.component.TlsProbe.Handshake;
import com.shadowtools.features.catalog.scanner.component.TlsSupport;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.dto.request.TlsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.ScanTiming;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Certificate;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Cipher;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Hsts;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse.Trust;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import javax.net.ssl.SSLException;
import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Inspects a server's TLS: certificate chain, trust, protocols, ciphers, ALPN and HSTS. */
@Service
@RequiredArgsConstructor
public class TlsScanService {

    private static final List<String> ALPN = List.of("h2", "http/1.1");
    private static final Pattern MAX_AGE = Pattern.compile("max-age\\s*=\\s*\"?(\\d{1,12})", Pattern.CASE_INSENSITIVE);

    private final TargetGuard guard;
    private final TlsProbe probe;
    private final PinnedHttpClient client;
    private final CertificateInspector inspector;
    private final ScanExecutor executor;
    private final ScanMetrics metrics;
    private final ScannerProperties properties;

    public TlsScanResponse scan(TlsScanRequest request) {
        try {
            NormalizedHost host = guard.normalizeHost(request.getHost());
            int port = request.getPort() == null ? 443 : request.getPort();
            guard.requireTlsPort(host, port);
            TlsScanResponse response =
                    executor.run(
                            properties.getTlsDeadlineMs(),
                            session -> run(session, host, port, request),
                            () -> empty("TIMEOUT", host.name(), port, true));
            metrics.count("tls", response.outcome());
            return response;
        } catch (ScanTargetException blocked) {
            metrics.count("tls", blocked.kind() == ScanTargetException.Kind.BLOCKED ? "BLOCKED" : "INVALID");
            throw blocked.toBusinessException();
        }
    }

    private TlsScanResponse run(ScanSession session, NormalizedHost host, int port, TlsScanRequest request) {
        long started = System.nanoTime();
        Resolved resolved;
        try {
            resolved = guard.resolve(host);
        } catch (UnknownHostException e) {
            return empty("DNS_FAILED", host.name(), port, false);
        }

        RecordingTrustManager recorder = new RecordingTrustManager();
        Handshake main = null;
        String outcome = "OK";
        try {
            main =
                    probe.handshake(
                            session, resolved.addresses(), host.name(), port,
                            new String[] {"TLSv1.3", "TLSv1.2"}, null, ALPN.toArray(String[]::new), recorder);
        } catch (ScanSession.DeadlineExceeded | SocketTimeoutException e) {
            outcome = "TIMEOUT";
        } catch (SSLException e) {
            outcome = "TLS_FAILED";
        } catch (IOException e) {
            outcome = session.expired() ? "TIMEOUT" : "CONNECT_FAILED";
        }
        if (outcome.equals("TIMEOUT") || outcome.equals("CONNECT_FAILED")) {
            return new TlsScanResponse(outcome, host.name(), port, null, null, null, List.of(), null,
                    null, null, Map.of(), Map.of(), null, outcome.equals("TIMEOUT"),
                    new ScanTiming(resolved.dnsMillis(), 0, 0, 0, resolved.dnsMillis() + ms(started)));
        }

        boolean[] partial = {false};
        List<Certificate> certs = List.of();
        Long days = null;
        Boolean complete = null;
        Trust trust = null;
        X509Certificate[] chain = recorder.chain();
        if (chain != null && chain.length > 0) {
            certs = inspector.describe(chain);
            days = certs.get(0).daysToExpiry();
            complete = inspector.chainComplete(chain, recorder.acceptedIssuers());
            trust = inspector.trust(chain, recorder.error(), complete, host.name());
        }

        Map<String, Boolean> protocols = new LinkedHashMap<>();
        if (!Boolean.FALSE.equals(request.getCheckProtocols())) {
            protocols.put("TLSv1.0", legacy(session, resolved, host, port, 1, partial));
            protocols.put("TLSv1.1", legacy(session, resolved, host, port, 2, partial));
            protocols.put("TLSv1.2", modern(session, resolved, host, port, "TLSv1.2", partial));
            protocols.put("TLSv1.3", modern(session, resolved, host, port, "TLSv1.3", partial));
        }

        Map<String, List<Cipher>> ciphers = new LinkedHashMap<>();
        if (!Boolean.FALSE.equals(request.getCheckCiphers())) {
            for (String protocol : List.of("TLSv1.3", "TLSv1.2")) {
                boolean supported = protocols.isEmpty()
                        ? main != null && protocol.equals(main.protocol())
                        : Boolean.TRUE.equals(protocols.get(protocol));
                if (supported) ciphers.put(protocol, enumerate(session, resolved, host, port, protocol, partial));
            }
        }

        Hsts hsts = new Hsts(false, false, null, null, false, false);
        if (!Boolean.FALSE.equals(request.getCheckHsts())
                && main != null
                && (port == 443 || port == 8443)
                && !session.expired()) {
            hsts = hsts(session, host, port, resolved, partial);
        } else if (!Boolean.FALSE.equals(request.getCheckHsts()) && session.expired()) {
            partial[0] = true;
        }

        TlsScanResponse.Negotiated negotiated = main == null ? null
                : new TlsScanResponse.Negotiated(main.protocol(), main.cipherSuite(), main.alpn());
        TlsScanResponse.Alpn alpn = main == null ? null
                : new TlsScanResponse.Alpn(ALPN, main.alpn(), "h2".equals(main.alpn()));
        ScanTiming timing = new ScanTiming(
                resolved.dnsMillis(),
                main == null ? 0 : main.connectMs(),
                main == null ? 0 : main.tlsMs(),
                0,
                resolved.dnsMillis() + ms(started));
        return new TlsScanResponse(
                outcome, host.name(), port,
                main == null ? null : main.remote().getHostAddress(),
                negotiated, alpn, certs, days, complete, trust, protocols, ciphers, hsts,
                partial[0], timing);
    }

    private Boolean legacy(ScanSession s, Resolved r, NormalizedHost h, int port, int minor, boolean[] partial) {
        if (s.expired()) {
            partial[0] = true;
            return null;
        }
        Boolean result = probe.legacyProtocolAccepted(s, r.addresses(), h.name(), port, minor);
        if (result == null) partial[0] = true;
        return result;
    }

    private Boolean modern(ScanSession s, Resolved r, NormalizedHost h, int port, String protocol, boolean[] partial) {
        if (s.expired()) {
            partial[0] = true;
            return null;
        }
        try {
            probe.handshake(s, r.addresses(), h.name(), port, new String[] {protocol}, null, null, null);
            return true;
        } catch (SSLException e) {
            return false;
        } catch (ScanSession.DeadlineExceeded | SocketTimeoutException e) {
            partial[0] = true;
            return null;
        } catch (IOException e) {
            return s.expired() ? null : false;
        }
    }

    /** Offers the remaining suites, notes the one the server picks, removes it, repeats. */
    private List<Cipher> enumerate(ScanSession s, Resolved r, NormalizedHost h, int port, String protocol, boolean[] partial) {
        boolean tls13 = protocol.equals("TLSv1.3");
        List<String> remaining = new ArrayList<>(TlsSupport.offerableSuites().stream()
                .filter(c -> TlsSupport.isTls13Suite(c) == tls13).toList());
        List<Cipher> accepted = new ArrayList<>();
        for (int i = 0; i < 64 && !remaining.isEmpty(); i++) {
            if (s.remainingMillis() < 1_500) {
                partial[0] = true;
                break;
            }
            try {
                Handshake hs = probe.handshake(s, r.addresses(), h.name(), port,
                        new String[] {protocol}, remaining.toArray(String[]::new), null, null);
                if (!remaining.remove(hs.cipherSuite())) break;
                accepted.add(new Cipher(hs.cipherSuite(), TlsSupport.forwardSecrecy(hs.cipherSuite(), protocol)));
            } catch (ScanSession.DeadlineExceeded | SocketTimeoutException e) {
                partial[0] = true;
                break;
            } catch (IOException e) {
                break; // no remaining suite accepted
            }
        }
        return accepted;
    }

    private Hsts hsts(ScanSession s, NormalizedHost h, int port, Resolved r, boolean[] partial) {
        try {
            ParsedUrl url = new ParsedUrl(true, h, port, "/");
            PinnedHttpClient.HopResult hop = client.fetch(s, url, r, "HEAD", Map.of(), false, 0);
            if (hop.error() != null) {
                if (hop.error().equals("TIMEOUT")) partial[0] = true;
                return new Hsts(false, false, null, null, false, false);
            }
            String header = hop.header("strict-transport-security");
            if (header == null) return new Hsts(true, false, null, null, false, false);
            if (header.length() > 512) header = header.substring(0, 512);
            Matcher m = MAX_AGE.matcher(header);
            Long maxAge = m.find() ? Long.parseLong(m.group(1)) : null;
            String lower = header.toLowerCase(Locale.ROOT);
            return new Hsts(true, true, header, maxAge, lower.contains("includesubdomains"), lower.contains("preload"));
        } catch (RuntimeException e) {
            partial[0] = true;
            return new Hsts(false, false, null, null, false, false);
        }
    }

    private TlsScanResponse empty(String outcome, String host, int port, boolean partial) {
        return new TlsScanResponse(outcome, host, port, null, null, null, List.of(), null, null, null,
                Map.of(), Map.of(), null, partial, new ScanTiming(0, 0, 0, 0, 0));
    }

    private static long ms(long start) {
        return (System.nanoTime() - start) / 1_000_000L;
    }
}

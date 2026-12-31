package com.shadowtools.features.catalog.scanner.service;

import com.shadowtools.features.catalog.scanner.component.MiniDnsClient;
import com.shadowtools.features.catalog.scanner.component.ScanExecutor;
import com.shadowtools.features.catalog.scanner.component.ScanMetrics;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.NormalizedHost;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.dto.request.DnsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.DnsScanResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.net.Inet6Address;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** DNS lookups through public resolvers only. */
@Service
@RequiredArgsConstructor
public class DnsScanService {

    private static final List<String> DEFAULT_TYPES = List.of("A", "AAAA", "CNAME", "MX", "TXT", "NS");

    private final TargetGuard guard;
    private final MiniDnsClient dns;
    private final ScanExecutor executor;
    private final ScanMetrics metrics;
    private final ScannerProperties properties;

    public DnsScanResponse scan(DnsScanRequest request) {
        try {
            Set<String> types = new LinkedHashSet<>();
            if (request.getTypes() != null) {
                for (String t : request.getTypes()) types.add(t.toUpperCase(Locale.ROOT));
            }
            String queryName = queryName(request.getName(), types);
            if (types.isEmpty()) types.addAll(DEFAULT_TYPES);
            DnsScanResponse response =
                    executor.run(
                            properties.getDnsDeadlineMs(),
                            session -> {
                                long start = System.nanoTime();
                                List<DnsScanResponse.Result> results = new ArrayList<>();
                                for (String type : types) {
                                    MiniDnsClient.Answer a = dns.query(session, queryName, type);
                                    results.add(new DnsScanResponse.Result(type, a.status(), a.records()));
                                }
                                return new DnsScanResponse(queryName, results, (System.nanoTime() - start) / 1_000_000L);
                            },
                            () -> new DnsScanResponse(queryName, List.of(), properties.getDnsDeadlineMs()));
            metrics.count("dns", "OK");
            return response;
        } catch (ScanTargetException blocked) {
            metrics.count("dns", blocked.kind() == ScanTargetException.Kind.BLOCKED ? "BLOCKED" : "INVALID");
            throw blocked.toBusinessException();
        }
    }

    /** Validates the name and returns the DNS name to ask for (reverse name for addresses). */
    private String queryName(String raw, Set<String> types) {
        String name = raw == null ? "" : raw.strip();
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".")) lower = lower.substring(0, lower.length() - 1);
        if (lower.endsWith(".in-addr.arpa") || lower.endsWith(".ip6.arpa")) {
            guard.normalizeHost(reverseToAddress(lower)); // refuses private and reserved addresses
            if (types.isEmpty()) types.add("PTR");
            return lower;
        }
        NormalizedHost host = guard.normalizeHost(name.startsWith("[") || name.contains(":") ? bracket(name) : name);
        if (host.literal() == null) return host.name();
        for (String t : types) {
            if (!t.equals("PTR")) throw ScanTargetException.invalid("TYPE_NOT_FOR_ADDRESS");
        }
        if (types.isEmpty()) types.add("PTR");
        return reverseName(host);
    }

    private static String bracket(String s) {
        return s.startsWith("[") ? s : "[" + s + "]";
    }

    private static String reverseName(NormalizedHost host) {
        byte[] b = host.literal().getAddress();
        StringBuilder sb = new StringBuilder();
        if (host.literal() instanceof Inet6Address) {
            for (int i = b.length - 1; i >= 0; i--) {
                sb.append(Integer.toHexString(b[i] & 0xf)).append('.').append(Integer.toHexString((b[i] >> 4) & 0xf)).append('.');
            }
            return sb.append("ip6.arpa").toString();
        }
        for (int i = b.length - 1; i >= 0; i--) sb.append(b[i] & 0xff).append('.');
        return sb.append("in-addr.arpa").toString();
    }

    private static String reverseToAddress(String arpa) {
        try {
            if (arpa.endsWith(".in-addr.arpa")) {
                String[] p = arpa.substring(0, arpa.length() - ".in-addr.arpa".length()).split("\\.");
                if (p.length != 4) throw ScanTargetException.invalid("BAD_HOST");
                return p[3] + "." + p[2] + "." + p[1] + "." + p[0];
            }
            String[] n = arpa.substring(0, arpa.length() - ".ip6.arpa".length()).split("\\.");
            if (n.length != 32) throw ScanTargetException.invalid("BAD_HOST");
            StringBuilder sb = new StringBuilder("[");
            for (int i = 31; i >= 0; i--) {
                if (n[i].length() != 1) throw ScanTargetException.invalid("BAD_HOST");
                sb.append(n[i]);
                if (i % 4 == 0 && i != 0) sb.append(':');
            }
            return sb.append(']').toString();
        } catch (NumberFormatException e) {
            throw ScanTargetException.invalid("BAD_HOST");
        }
    }
}

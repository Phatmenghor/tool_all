package com.shadowtools.features.catalog.scanner;

import com.shadowtools.features.catalog.scanner.component.CertificateInspector;
import com.shadowtools.features.catalog.scanner.component.HostResolver;
import com.shadowtools.features.catalog.scanner.component.MiniDnsClient;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient;
import com.shadowtools.features.catalog.scanner.component.ScanExecutor;
import com.shadowtools.features.catalog.scanner.component.ScanMetrics;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.component.TlsProbe;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import com.shadowtools.features.catalog.scanner.service.DnsScanService;
import com.shadowtools.features.catalog.scanner.service.HttpScanService;
import com.shadowtools.features.catalog.scanner.service.TlsScanService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

/** The real scanner wired by hand with an injected resolver (no Spring, no internet needed). */
final class ScannerRig {

    /** Resolver whose answers are scripted per name and per call, counting every lookup. */
    static final class FakeResolver implements HostResolver {
        final Map<String, List<List<String>>> script = new ConcurrentHashMap<>();
        final Map<String, AtomicInteger> calls = new ConcurrentHashMap<>();

        FakeResolver on(String name, String... addresses) {
            script.computeIfAbsent(name, k -> new ArrayList<>()).add(List.of(addresses));
            return this;
        }

        int callsFor(String name) {
            AtomicInteger c = calls.get(name);
            return c == null ? 0 : c.get();
        }

        @Override
        public InetAddress[] resolve(String host) throws UnknownHostException {
            List<List<String>> answers = script.get(host);
            if (answers == null) throw new UnknownHostException();
            int n = calls.computeIfAbsent(host, k -> new AtomicInteger()).getAndIncrement();
            List<String> answer = answers.get(Math.min(n, answers.size() - 1));
            InetAddress[] out = new InetAddress[answer.size()];
            for (int i = 0; i < out.length; i++) out[i] = InetAddress.getByName(answer.get(i));
            return out;
        }
    }

    final ScannerProperties props = new ScannerProperties();
    final FakeResolver resolver = new FakeResolver();
    final TargetGuard guard;
    final PinnedHttpClient client;
    final TlsProbe probe;
    final ScanExecutor executor;
    final SimpleMeterRegistry registry = new SimpleMeterRegistry();
    final ScanMetrics metrics = new ScanMetrics(registry);
    final HttpScanService http;
    final TlsScanService tls;
    final DnsScanService dns;

    ScannerRig(Consumer<ScannerProperties> customize) {
        props.setTestAllowedHosts(List.of("scan.test"));
        customize.accept(props);
        guard = new TargetGuard(props, resolver);
        client = new PinnedHttpClient(props);
        probe = new TlsProbe(client, props);
        executor = new ScanExecutor(props);
        http = new HttpScanService(guard, client, probe, executor, metrics, props);
        tls = new TlsScanService(guard, probe, client, new CertificateInspector(), executor, metrics, props);
        dns = new DnsScanService(guard, new MiniDnsClient(props), executor, metrics, props);
    }

    ScannerRig() {
        this(p -> {});
    }
}

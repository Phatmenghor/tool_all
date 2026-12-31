package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.dto.request.HttpScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

/** Positive and negative HTTP scans against a local loopback server (no internet needed). */
class HttpScannerTest {

    private HttpServer server;
    private int port;
    private final AtomicReference<String> lastHostHeader = new AtomicReference<>();
    private final AtomicReference<Map<String, List<String>>> lastHeaders = new AtomicReference<>();

    @BeforeEach
    void startServer() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        port = server.getAddress().getPort();
        server.createContext("/ok", ex -> {
            lastHostHeader.set(ex.getRequestHeaders().getFirst("Host"));
            lastHeaders.set(Map.copyOf(ex.getRequestHeaders()));
            ex.getResponseHeaders().add("Content-Type", "text/plain; charset=utf-8");
            ex.getResponseHeaders().add("Alt-Svc", "h3=\":443\"; ma=86400");
            ex.getResponseHeaders().add("X-Dup", "a");
            ex.getResponseHeaders().add("X-Dup", "b");
            reply(ex, 200, "hello scanner");
        });
        server.createContext("/redir", ex -> redirect(ex, 301, "/ok"));
        server.createContext("/loop", ex -> redirect(ex, 302, "/loop"));
        server.createContext("/nolocation", ex -> reply(ex, 302, ""));
        server.createContext("/chain1", ex -> redirect(ex, 302, "/chain2"));
        server.createContext("/chain2", ex -> redirect(ex, 307, "/chain3"));
        server.createContext("/chain3", ex -> redirect(ex, 308, "/ok"));
        server.createContext("/to-evil", ex -> redirect(ex, 302, "http://evil.test:" + port + "/ok"));
        for (var e : Map.of(
                "/to-private", "http://10.0.0.1/",
                "/to-meta", "http://169.254.169.254/latest/meta-data/",
                "/to-ftp", "ftp://example.com/",
                "/to-file", "file:///etc/passwd",
                "/to-creds", "http://user:pw@scan.test/",
                "/to-hex", "http://0x7f.0.0.1/",
                "/to-decimal", "http://2130706433/",
                "/to-v6", "http://[::1]/",
                "/to-mapped", "http://[::ffff:127.0.0.1]/").entrySet()) {
            server.createContext(e.getKey(), ex -> redirect(ex, 302, e.getValue()));
        }
        server.createContext("/to-badport", ex -> redirect(ex, 302, "http://public.test:22/"));
        server.createContext("/to-meta-name", ex -> redirect(ex, 302, "http://metadata.google.internal/"));
        server.createContext("/to-rebind", ex -> redirect(ex, 302, "http://rebind.test:" + port + "/ok"));
        server.createContext("/big", ex -> {
            ex.sendResponseHeaders(200, 5_000_000L);
            try (OutputStream out = ex.getResponseBody()) {
                byte[] chunk = new byte[8192];
                for (int i = 0; i < 700; i++) out.write(chunk);
            } catch (IOException ignored) {
                // client stopped reading, as intended
            }
        });
        server.createContext("/endless", ex -> {
            ex.sendResponseHeaders(200, 0);
            try (OutputStream out = ex.getResponseBody()) {
                byte[] chunk = new byte[8192];
                for (int i = 0; i < 2000; i++) out.write(chunk);
            } catch (IOException ignored) {
                // client stopped reading, as intended
            }
        });
        server.createContext("/flood", ex -> {
            for (int i = 0; i < 300; i++) ex.getResponseHeaders().add("X-F" + i, "v");
            reply(ex, 200, "x");
        });
        server.createContext("/fatheader", ex -> {
            ex.getResponseHeaders().add("X-Fat", "x".repeat(20_000));
            reply(ex, 200, "x");
        });
        server.createContext("/gzip", ex -> {
            ex.getResponseHeaders().add("Content-Encoding", "gzip");
            reply(ex, 200, "not really gzip");
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private static void reply(HttpExchange ex, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        ex.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            try (OutputStream out = ex.getResponseBody()) {
                out.write(bytes);
            }
        }
        ex.close();
    }

    private static void redirect(HttpExchange ex, int status, String location) throws IOException {
        ex.getResponseHeaders().add("Location", location);
        reply(ex, status, "");
    }

    private ScannerRig rig() {
        ScannerRig rig = new ScannerRig(p -> p.setHttpPorts(List.of(80, 443, port)));
        rig.resolver.on("scan.test", "127.0.0.1")
                .on("evil.test", "127.0.0.1")
                .on("public.test", "93.184.216.34")
                .on("rebind.test", "93.184.216.34", "127.0.0.1");
        return rig;
    }

    private HttpScanRequest req(String path) {
        HttpScanRequest r = new HttpScanRequest();
        r.setUrl("http://scan.test:" + port + path);
        return r;
    }

    @Test
    void getReportsStatusHeadersBodyAndTiming() {
        ScannerRig rig = rig();
        HttpScanRequest r = req("/ok");
        r.setIncludeBody(true);
        r.setBodyLimit(5);
        r.setHeaders(Map.of("User-Agent", "TestAgent/1", "Accept", "text/plain"));
        HttpScanResponse res = rig.http.scan(r);
        assertThat(res.outcome()).isEqualTo("OK");
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.statusText()).isEqualTo("OK");
        assertThat(res.protocol()).isEqualTo("HTTP/1.1");
        assertThat(res.contentType()).startsWith("text/plain");
        assertThat(res.contentLength()).isEqualTo(13L);
        assertThat(res.bodyBytes()).isEqualTo(13);
        assertThat(res.bodyTruncated()).isFalse();
        assertThat(res.bodySample()).isEqualTo("hello");
        assertThat(res.http3Advertised()).isTrue();
        assertThat(res.http2Supported()).isNull();
        assertThat(res.headers().stream().filter(h -> h.name().equalsIgnoreCase("x-dup")).count()).isEqualTo(2);
        assertThat(res.remoteAddress()).isEqualTo("127.0.0.1");
        assertThat(res.hops()).hasSize(1);
        assertThat(res.timing().totalMs()).isGreaterThanOrEqualTo(0);
        assertThat(res.timing().tlsMs()).isZero();
        assertThat(res.finalUrl()).isEqualTo("http://scan.test:" + port + "/ok");
        // the original name is sent as Host, and only allow-listed headers go out
        assertThat(lastHostHeader.get()).isEqualTo("scan.test:" + port);
        assertThat(lastHeaders.get().get("User-agent")).containsExactly("TestAgent/1");
        assertThat(lastHeaders.get()).doesNotContainKeys("Cookie", "Authorization", "Proxy-authorization");
        assertThat(rig.registry.counter("shadowtools.scanner.requests", "type", "http", "outcome", "OK").count())
                .isEqualTo(1.0);
    }

    @Test
    void bodySampleIsOmittedUnlessRequestedOrWhenCompressed() {
        ScannerRig rig = rig();
        assertThat(rig.http.scan(req("/ok")).bodySample()).isNull();
        HttpScanRequest gz = req("/gzip");
        gz.setIncludeBody(true);
        HttpScanResponse res = rig.http.scan(gz);
        assertThat(res.contentEncoding()).isEqualTo("gzip");
        assertThat(res.bodySample()).isNull();
    }

    @Test
    void headRequestHasNoBody() {
        HttpScanRequest r = req("/ok");
        r.setMethod("head");
        HttpScanResponse res = rig().http.scan(r);
        assertThat(res.status()).isEqualTo(200);
        assertThat(res.bodyBytes()).isZero();
    }

    @Test
    void followsRedirectChainWithPerHopStatus() {
        HttpScanResponse res = rig().http.scan(req("/chain1"));
        assertThat(res.outcome()).isEqualTo("OK");
        assertThat(res.hops()).extracting(HttpScanResponse.Hop::status).containsExactly(302, 307, 308, 200);
        assertThat(res.hops().get(0).location()).isEqualTo("/chain2");
        assertThat(res.redirectCount()).isEqualTo(3);
        assertThat(res.finalUrl()).endsWith("/ok");
    }

    @Test
    void doesNotFollowWhenAskedNotTo() {
        HttpScanRequest r = req("/redir");
        r.setFollowRedirects(false);
        HttpScanResponse res = rig().http.scan(r);
        assertThat(res.status()).isEqualTo(301);
        assertThat(res.hops()).hasSize(1);
        assertThat(res.redirectCount()).isZero();
    }

    @Test
    void stopsAtMaxRedirects() {
        HttpScanRequest r = req("/loop");
        HttpScanResponse res = rig().http.scan(r);
        assertThat(res.outcome()).isEqualTo("TOO_MANY_REDIRECTS");
        assertThat(res.hops()).hasSize(6); // the first request plus five redirects
        r.setMaxRedirects(1);
        assertThat(rig().http.scan(r).hops()).hasSize(2);
    }

    @Test
    void redirectWithoutLocationIsReported() {
        assertThat(rig().http.scan(req("/nolocation")).outcome()).isEqualTo("REDIRECT_INVALID");
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "/to-evil", "/to-private", "/to-meta", "/to-ftp", "/to-file", "/to-creds", "/to-hex", "/to-decimal",
        "/to-v6", "/to-mapped", "/to-badport", "/to-meta-name", "/to-rebind"
    })
    void everyRedirectHopIsValidated(String path) {
        HttpScanResponse res = rig().http.scan(req(path));
        assertThat(res.outcome()).isEqualTo("REDIRECT_BLOCKED");
        HttpScanResponse.Hop last = res.hops().get(res.hops().size() - 1);
        assertThat(last.blocked()).isTrue();
        assertThat(last.blockReason()).isNotBlank();
        assertThat(last.status()).isNull();
        assertThat(res.hops()).hasSize(2);
        assertThat(res.hops().get(0).status()).isEqualTo(302);
    }

    @Test
    void redirectToNameResolvingToLoopbackIsBlockedByAddress() {
        HttpScanResponse res = rig().http.scan(req("/to-evil"));
        assertThat(res.hops().get(1).blockReason()).isEqualTo("ADDRESS_BLOCKED");
    }

    @Test
    void mixedPublicAndPrivateAnswerIsRefusedAsRebindingSignal() {
        HttpScanResponse res = rig().http.scan(req("/to-rebind"));
        assertThat(res.outcome()).isEqualTo("REDIRECT_BLOCKED");
        assertThat(res.hops().get(1).blockReason()).isEqualTo("ADDRESS_BLOCKED");
    }

    @Test
    void resolvesOncePerHopAndConnectsToThePinnedAddress() {
        // First lookup says loopback (our server); any later lookup would say "private".
        ScannerRig rig = new ScannerRig();
        rig.resolver.on("scan.test", "127.0.0.1").on("scan.test", "10.9.9.9");
        HttpScanResponse res = rig.http.scan(req("/ok"));
        assertThat(res.outcome()).isEqualTo("OK");
        assertThat(res.remoteAddress()).isEqualTo("127.0.0.1");
        assertThat(rig.resolver.callsFor("scan.test")).isEqualTo(1);
        // a redirect to the same name is a new hop, so it is resolved (and checked) again
        HttpScanRequest r = req("/redir");
        ScannerRig rig2 = new ScannerRig();
        rig2.resolver.on("scan.test", "127.0.0.1");
        assertThat(rig2.http.scan(r).hops()).hasSize(2);
        assertThat(rig2.resolver.callsFor("scan.test")).isEqualTo(2);
    }

    @Test
    void firstHopBlockedIsA403WithoutEchoingTheTarget() {
        ScannerRig rig = rig();
        for (String url : new String[] {"http://127.0.0.1:" + port + "/ok", "http://localhost:" + port + "/", "ftp://scan.test/"}) {
            HttpScanRequest r = new HttpScanRequest();
            r.setUrl(url);
            assertThatThrownBy(() -> rig.http.scan(r))
                    .isInstanceOfSatisfying(BusinessException.class, e -> {
                        assertThat(e.getStatus().value()).isEqualTo(403);
                        assertThat(e.getErrorCode()).isEqualTo("TARGET_NOT_ALLOWED");
                        assertThat(e.getMessage()).doesNotContain("127").doesNotContain("localhost").doesNotContain("scan.test");
                    });
        }
        // name that resolves to a private address on the very first hop
        rig.resolver.on("private.example", "10.0.0.7");
        HttpScanRequest r = new HttpScanRequest();
        r.setUrl("http://private.example/");
        assertThatThrownBy(() -> rig.http.scan(r)).isInstanceOfSatisfying(BusinessException.class, e -> {
            assertThat(e.getStatus().value()).isEqualTo(403);
            assertThat(e.getDetails().toString()).contains("ADDRESS_BLOCKED").doesNotContain("10.0.0.7");
        });
        assertThat(rig.registry.counter("shadowtools.scanner.requests", "type", "http", "outcome", "BLOCKED").count())
                .isEqualTo(4.0);
    }

    @Test
    void hugeResponseIsCappedAndNotReadToTheEnd() {
        ScannerRig rig = new ScannerRig(p -> p.setMaxBodyBytes(100_000));
        rig.resolver.on("scan.test", "127.0.0.1");
        for (String path : new String[] {"/big", "/endless"}) {
            HttpScanResponse res = rig.http.scan(req(path));
            assertThat(res.outcome()).as(path).isEqualTo("OK");
            assertThat(res.bodyTruncated()).as(path).isTrue();
            assertThat(res.bodyBytes()).as(path).isLessThanOrEqualTo(100_000);
        }
    }

    @Test
    void headerFloodAndOversizedHeadersAreRejected() {
        ScannerRig rig = rig();
        assertThat(rig.http.scan(req("/flood")).outcome()).isEqualTo("RESPONSE_INVALID");
        assertThat(rig.http.scan(req("/fatheader")).outcome()).isEqualTo("RESPONSE_INVALID");
    }

    @Test
    void slowLorisServerIsCutOffByTheTotalDeadline() throws Exception {
        try (ServerSocket slow = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
            Thread t = Thread.ofVirtual().start(() -> {
                try (Socket s = slow.accept()) {
                    s.getInputStream().read(new byte[2048]);
                    OutputStream out = s.getOutputStream();
                    out.write("HTTP/1.1 200 OK\r\n".getBytes(StandardCharsets.US_ASCII));
                    for (int i = 0; i < 100; i++) {
                        out.write('X');
                        out.flush();
                        Thread.sleep(250);
                    }
                } catch (Exception ignored) {
                    // the scanner hung up
                }
            });
            ScannerRig rig = new ScannerRig(p -> {
                p.setHttpDeadlineMs(1_500);
                p.setReadTimeoutMs(5_000);
            });
            rig.resolver.on("scan.test", "127.0.0.1");
            HttpScanRequest r = new HttpScanRequest();
            r.setUrl("http://scan.test:" + slow.getLocalPort() + "/");
            long start = System.nanoTime();
            HttpScanResponse res = rig.http.scan(r);
            long elapsedMs = (System.nanoTime() - start) / 1_000_000;
            assertThat(res.outcome()).isEqualTo("TIMEOUT");
            assertThat(elapsedMs).isLessThan(4_000);
            t.interrupt();
        }
    }

    @Test
    void silentServerHitsTheReadTimeout() throws Exception {
        try (ServerSocket silent = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
            Thread.ofVirtual().start(() -> {
                try (Socket s = silent.accept()) {
                    Thread.sleep(10_000);
                } catch (Exception ignored) {
                    // done
                }
            });
            ScannerRig rig = new ScannerRig(p -> {
                p.setReadTimeoutMs(400);
                p.setHttpDeadlineMs(5_000);
            });
            rig.resolver.on("scan.test", "127.0.0.1");
            HttpScanRequest r = new HttpScanRequest();
            r.setUrl("http://scan.test:" + silent.getLocalPort() + "/");
            long start = System.nanoTime();
            assertThat(rig.http.scan(r).outcome()).isEqualTo("TIMEOUT");
            assertThat((System.nanoTime() - start) / 1_000_000).isLessThan(3_000);
        }
    }

    @Test
    void connectionRefusedAndUnknownHostAreOutcomesNotErrors() throws Exception {
        int closedPort;
        try (ServerSocket s = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            closedPort = s.getLocalPort();
        }
        ScannerRig rig = rig();
        HttpScanRequest refused = new HttpScanRequest();
        refused.setUrl("http://scan.test:" + closedPort + "/");
        assertThat(rig.http.scan(refused).outcome()).isEqualTo("CONNECT_FAILED");
        HttpScanRequest unknown = new HttpScanRequest();
        unknown.setUrl("http://does-not-exist.example/");
        assertThat(rig.http.scan(unknown).outcome()).isEqualTo("DNS_FAILED");
    }

    @Test
    void scannerBusyWhenAllWorkersAndQueueAreTaken() throws Exception {
        try (ServerSocket silent = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
            Thread.ofVirtual().start(() -> {
                try {
                    while (true) {
                        Socket s = silent.accept();
                        Thread.sleep(5_000);
                        s.close();
                    }
                } catch (Exception ignored) {
                    // done
                }
            });
            ScannerRig rig = new ScannerRig(p -> {
                p.setWorkers(1);
                p.setQueueSize(1);
                p.setReadTimeoutMs(2_000);
                p.setHttpDeadlineMs(2_500);
            });
            rig.resolver.on("scan.test", "127.0.0.1");
            HttpScanRequest r = new HttpScanRequest();
            r.setUrl("http://scan.test:" + silent.getLocalPort() + "/");
            List<Thread> threads = new java.util.ArrayList<>();
            for (int i = 0; i < 2; i++) {
                threads.add(Thread.ofVirtual().start(() -> rig.http.scan(r)));
                Thread.sleep(150);
            }
            assertThatThrownBy(() -> rig.http.scan(r)).isInstanceOfSatisfying(BusinessException.class, e -> {
                assertThat(e.getStatus().value()).isEqualTo(503);
                assertThat(e.getErrorCode()).isEqualTo("SCAN_BUSY");
            });
            for (Thread t : threads) t.join();
        }
    }
}

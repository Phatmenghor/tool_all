package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.dto.request.HttpScanRequest;
import com.shadowtools.features.catalog.scanner.dto.request.TlsScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse;
import com.shadowtools.features.catalog.scanner.dto.response.TlsScanResponse;
import com.sun.net.httpserver.HttpsConfigurator;
import com.sun.net.httpserver.HttpsServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.util.List;

/** TLS and HTTPS scans against a local HTTPS server that uses a throw-away self-signed certificate. */
class TlsScannerTest {

    private static HttpsServer server;
    private static int port;

    @BeforeAll
    static void start(@TempDir Path dir) throws Exception {
        Path store = dir.resolve("test.p12");
        String keytool = Path.of(System.getProperty("java.home"), "bin", "keytool").toString();
        Process p = new ProcessBuilder(keytool, "-genkeypair", "-alias", "t", "-keyalg", "RSA", "-keysize", "2048",
                "-sigalg", "SHA256withRSA", "-dname", "CN=scan.test", "-ext", "san=dns:scan.test,dns:*.wild.test,ip:127.0.0.1",
                "-validity", "30", "-storetype", "PKCS12", "-keystore", store.toString(),
                "-storepass", "changeit", "-keypass", "changeit")
                .redirectErrorStream(true).start();
        try (InputStream in = p.getInputStream()) {
            in.readAllBytes();
        }
        assertThat(p.waitFor()).isZero();
        KeyStore ks = KeyStore.getInstance("PKCS12");
        try (InputStream in = Files.newInputStream(store)) {
            ks.load(in, "changeit".toCharArray());
        }
        KeyManagerFactory kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        kmf.init(ks, "changeit".toCharArray());
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(kmf.getKeyManagers(), null, null);
        server = HttpsServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.setHttpsConfigurator(new HttpsConfigurator(ctx));
        server.createContext("/", ex -> {
            ex.getResponseHeaders().add("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
            ex.sendResponseHeaders(200, -1);
            ex.close();
        });
        server.start();
        port = server.getAddress().getPort();
    }

    @AfterAll
    static void stop() {
        server.stop(0);
    }

    private ScannerRig rig() {
        ScannerRig rig = new ScannerRig();
        rig.resolver.on("scan.test", "127.0.0.1");
        return rig;
    }

    private TlsScanRequest req() {
        TlsScanRequest r = new TlsScanRequest();
        r.setHost("scan.test");
        r.setPort(port);
        return r;
    }

    @Test
    void reportsChainTrustProtocolsCiphersAndHsts() {
        TlsScanResponse res = rig().tls.scan(req());
        assertThat(res.outcome()).isEqualTo("OK");
        assertThat(res.remoteAddress()).isEqualTo("127.0.0.1");
        assertThat(res.negotiated().protocol()).isEqualTo("TLSv1.3");
        assertThat(res.negotiated().cipherSuite()).startsWith("TLS_");
        assertThat(res.alpn().http2()).isFalse();

        assertThat(res.certificates()).hasSize(1);
        var leaf = res.certificates().get(0);
        assertThat(leaf.role()).isEqualTo("LEAF");
        assertThat(leaf.subject()).contains("CN=scan.test");
        assertThat(leaf.issuer()).contains("CN=scan.test");
        assertThat(leaf.selfSigned()).isTrue();
        assertThat(leaf.sans()).extracting(s -> s.type() + ":" + s.value())
                .contains("DNS:scan.test", "DNS:*.wild.test", "IP:127.0.0.1");
        assertThat(leaf.keyAlgorithm()).isEqualTo("RSA");
        assertThat(leaf.keySize()).isEqualTo(2048);
        assertThat(leaf.signatureAlgorithm()).containsIgnoringCase("SHA256withRSA");
        assertThat(leaf.sha256Fingerprint()).matches("([0-9A-F]{2}:){31}[0-9A-F]{2}");
        assertThat(leaf.expired()).isFalse();
        assertThat(res.daysToExpiry()).isBetween(28L, 30L);
        assertThat(leaf.ocspUrls()).isEmpty();

        assertThat(res.trust().trusted()).isFalse();
        assertThat(res.trust().errorCode()).isEqualTo("SELF_SIGNED");
        assertThat(res.trust().hostnameMatches()).isTrue();
        assertThat(res.chainComplete()).isTrue(); // a self-signed certificate is its own root

        assertThat(res.protocols()).containsEntry("TLSv1.0", false).containsEntry("TLSv1.1", false)
                .containsEntry("TLSv1.2", true).containsEntry("TLSv1.3", true);
        assertThat(res.ciphers().get("TLSv1.3")).isNotEmpty();
        assertThat(res.ciphers().get("TLSv1.3")).allMatch(c -> c.forwardSecrecy());
        assertThat(res.ciphers().get("TLSv1.2")).isNotEmpty();
        assertThat(res.ciphers().get("TLSv1.2")).extracting(TlsScanResponse.Cipher::name).doesNotHaveDuplicates();

        assertThat(res.hsts().checked()).isFalse(); // port is not 443/8443, so no HTTPS request is made
        assertThat(res.partial()).isFalse();
    }

    @Test
    void hostnameMismatchIsReported() {
        ScannerRig rig = rig();
        rig.resolver.on("other.test", "127.0.0.1");
        rig.props.setTestAllowedHosts(List.of("scan.test", "other.test"));
        TlsScanRequest r = req();
        r.setHost("other.test");
        r.setCheckCiphers(false);
        r.setCheckProtocols(false);
        TlsScanResponse res = rig.tls.scan(r);
        assertThat(res.trust().hostnameMatches()).isFalse();
        assertThat(res.protocols()).isEmpty();
        assertThat(res.ciphers()).isEmpty();
    }

    @Test
    void httpsScanVerifiesCertificatesSoUntrustedChainIsATlsFailure() {
        HttpScanRequest r = new HttpScanRequest();
        r.setUrl("https://scan.test:" + port + "/");
        HttpScanResponse res = rig().http.scan(r);
        assertThat(res.outcome()).isEqualTo("TLS_FAILED");
        assertThat(res.status()).isNull();
        assertThat(res.hops().get(0).error()).isEqualTo("TLS_FAILED");
    }

    @Test
    void tlsScanOfBlockedTargetsIsRefused() {
        ScannerRig rig = rig();
        rig.resolver.on("internal-ip.example", "192.168.1.10");
        for (String host : new String[] {"localhost", "127.0.0.1", "[::1]", "0x7f.0.0.1", "2130706433", "169.254.169.254",
                "metadata.google.internal", "10.0.0.1", "100.100.100.200", "[fd00:ec2::254]", "internal-ip.example",
                "db.internal", "[::ffff:10.0.0.1]"}) {
            TlsScanRequest r = new TlsScanRequest();
            r.setHost(host);
            assertThatThrownBy(() -> rig.tls.scan(r)).as(host)
                    .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.getStatus().value()).isIn(400, 403));
        }
    }

    @Test
    void tlsScanPortsAreAllowListed() {
        ScannerRig rig = rig();
        rig.resolver.on("public.example", "93.184.216.34");
        for (int bad : new int[] {22, 25, 80, 3306, 6379, 8080}) {
            TlsScanRequest r = new TlsScanRequest();
            r.setHost("public.example");
            r.setPort(bad);
            assertThatThrownBy(() -> rig.tls.scan(r)).as("port " + bad)
                    .isInstanceOfSatisfying(BusinessException.class, e -> {
                        assertThat(e.getStatus().value()).isEqualTo(403);
                        assertThat(e.getDetails().toString()).contains("PORT_NOT_ALLOWED");
                    });
        }
    }

    @Test
    void closedPortAndNonTlsServerAreOutcomes() throws Exception {
        int closed;
        try (ServerSocket s = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
            closed = s.getLocalPort();
        }
        TlsScanRequest r = req();
        r.setPort(closed);
        assertThat(rig().tls.scan(r).outcome()).isEqualTo("CONNECT_FAILED");
        TlsScanRequest unknown = new TlsScanRequest();
        unknown.setHost("nope.example");
        assertThat(rig().tls.scan(unknown).outcome()).isEqualTo("DNS_FAILED");
    }
}

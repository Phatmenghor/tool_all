package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.features.catalog.scanner.ScannerRig.FakeResolver;
import com.shadowtools.features.catalog.scanner.component.ScanTargetException;
import com.shadowtools.features.catalog.scanner.component.TargetGuard;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.net.UnknownHostException;

class TargetGuardTest {

    private final FakeResolver resolver = new FakeResolver();
    private final TargetGuard guard = new TargetGuard(new ScannerProperties(), resolver);

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        // loopback in every spelling
        "http://localhost/|HOSTNAME_BLOCKED",
        "http://LOCALHOST./|HOSTNAME_BLOCKED",
        "http://foo.localhost/|HOSTNAME_BLOCKED",
        "http://127.0.0.1/|ADDRESS_BLOCKED",
        "http://127.0.0.1:8080/|ADDRESS_BLOCKED",
        "http://127.1/|ADDRESS_FORM_NOT_ALLOWED",
        "http://2130706433/|ADDRESS_FORM_NOT_ALLOWED",
        "http://0x7f000001/|ADDRESS_FORM_NOT_ALLOWED",
        "http://0x7f.0.0.1/|ADDRESS_FORM_NOT_ALLOWED",
        "http://0177.0.0.1/|ADDRESS_FORM_NOT_ALLOWED",
        "http://017700000001/|ADDRESS_FORM_NOT_ALLOWED",
        "http://127.000.000.001/|ADDRESS_FORM_NOT_ALLOWED",
        "http://１２７.０.０.１/|ADDRESS_BLOCKED",
        "http://127。0。0。1/|ADDRESS_BLOCKED",
        "http://①②⑦.0.0.1/|ADDRESS_BLOCKED",
        "http://[::1]/|ADDRESS_BLOCKED",
        "http://[::]/|ADDRESS_BLOCKED",
        "http://[0:0:0:0:0:0:0:1]/|ADDRESS_BLOCKED",
        "http://[::ffff:127.0.0.1]/|ADDRESS_BLOCKED",
        "http://[::ffff:7f00:1]/|ADDRESS_BLOCKED",
        "http://[::ffff:169.254.169.254]/|ADDRESS_BLOCKED",
        "http://[::127.0.0.1]/|ADDRESS_BLOCKED",
        "http://[fe80::1%25eth0]/|ADDRESS_FORM_NOT_ALLOWED",
        "http://[fe80::1]/|ADDRESS_BLOCKED",
        // private, link-local, CGNAT, reserved
        "http://10.0.0.1/|ADDRESS_BLOCKED",
        "http://172.16.0.1/|ADDRESS_BLOCKED",
        "http://172.31.255.255/|ADDRESS_BLOCKED",
        "http://192.168.1.1/|ADDRESS_BLOCKED",
        "http://169.254.1.1/|ADDRESS_BLOCKED",
        "http://100.64.0.1/|ADDRESS_BLOCKED",
        "http://0.0.0.0/|ADDRESS_BLOCKED",
        "http://224.0.0.1/|ADDRESS_BLOCKED",
        "http://240.0.0.1/|ADDRESS_BLOCKED",
        "http://255.255.255.255/|ADDRESS_BLOCKED",
        "http://198.18.0.1/|ADDRESS_BLOCKED",
        "http://[fc00::1]/|ADDRESS_BLOCKED",
        "http://[ff02::1]/|ADDRESS_BLOCKED",
        "http://[2001:db8::1]/|ADDRESS_BLOCKED",
        "http://[2002:7f00:1::]/|ADDRESS_BLOCKED",
        "http://[64:ff9b::7f00:1]/|ADDRESS_BLOCKED",
        // cloud metadata
        "http://169.254.169.254/latest/meta-data/|ADDRESS_BLOCKED",
        "http://169.254.170.2/v2/credentials|ADDRESS_BLOCKED",
        "http://[fd00:ec2::254]/|ADDRESS_BLOCKED",
        "http://100.100.100.200/|ADDRESS_BLOCKED",
        "http://192.0.0.192/|ADDRESS_BLOCKED",
        "http://168.63.129.16/|ADDRESS_BLOCKED",
        "http://metadata.google.internal/computeMetadata/v1/|HOSTNAME_BLOCKED",
        "http://metadata/|HOSTNAME_BLOCKED",
        "http://instance-data/|HOSTNAME_BLOCKED",
        // internal names
        "http://db.internal/|HOSTNAME_BLOCKED",
        "http://printer.local/|HOSTNAME_BLOCKED",
        "http://router.lan/|HOSTNAME_BLOCKED",
        "http://intranet/|HOSTNAME_BLOCKED",
        "http://1.0.0.127.in-addr.arpa/|HOSTNAME_BLOCKED",
        // schemes, credentials, ports
        "ftp://example.com/|SCHEME_NOT_ALLOWED",
        "file:///etc/passwd|SCHEME_NOT_ALLOWED",
        "gopher://example.com:70/|SCHEME_NOT_ALLOWED",
        "javascript:alert(1)|SCHEME_NOT_ALLOWED",
        "data:text/html,hi|SCHEME_NOT_ALLOWED",
        "http://user:pw@example.com/|CREDENTIALS_NOT_ALLOWED",
        "https://user@example.com/|CREDENTIALS_NOT_ALLOWED",
        "http://example.com@127.0.0.1/|CREDENTIALS_NOT_ALLOWED",
        "http://127.0.0.1:80@example.com/|CREDENTIALS_NOT_ALLOWED",
        "http://example.com:22/|PORT_NOT_ALLOWED",
        "http://example.com:25/|PORT_NOT_ALLOWED",
        "http://example.com:6379/|PORT_NOT_ALLOWED",
        "http://example.com:3306/|PORT_NOT_ALLOWED",
        "https://example.com:9200/|PORT_NOT_ALLOWED",
    })
    void blocksUrl(String url, String reason) {
        assertThatThrownBy(() -> guard.parseUrl(url))
                .isInstanceOf(ScanTargetException.class)
                .satisfies(e -> {
                    ScanTargetException t = (ScanTargetException) e;
                    assertThat(t.kind()).isEqualTo(ScanTargetException.Kind.BLOCKED);
                    assertThat(t.reason()).isEqualTo(reason);
                    assertThat(t.toBusinessException().getStatus().value()).isEqualTo(403);
                    assertThat(t.toBusinessException().getErrorCode()).isEqualTo("TARGET_NOT_ALLOWED");
                    assertThat(t.toBusinessException().getMessage()).doesNotContain("127").doesNotContain("169");
                });
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "   ", "example.com", "//example.com/", "http://", "http:///path", "http:example.com",
        "http://exa mple.com/", "http://example.com\\@evil.com/", "http://example.com/\r\nHost: evil",
        "http://a..b.com/", "http://-bad.com/", "http://bad-.com/", "http://exa_mple.com/", "http://[::1/",
        "http://example.com:/", "http://example.com:99999/", "http://example.com:0/", "http://example.com:80:80/",
        "http://[zz::1]/", "http://%65xample.com/"
    })
    void rejectsMalformed(String url) {
        assertThatThrownBy(() -> guard.parseUrl(url))
                .isInstanceOf(ScanTargetException.class)
                .satisfies(e -> assertThat(((ScanTargetException) e).kind()).isIn(
                        ScanTargetException.Kind.INVALID, ScanTargetException.Kind.BLOCKED));
    }

    @Test
    void normalisesHostsAndKeepsPublicLiterals() {
        var u = guard.parseUrl("HTTPS://Example.COM./Path?q=1#frag");
        assertThat(u.https()).isTrue();
        assertThat(u.host().name()).isEqualTo("example.com");
        assertThat(u.port()).isEqualTo(443);
        assertThat(u.pathAndQuery()).isEqualTo("/Path?q=1");
        assertThat(guard.parseUrl("http://example.com").pathAndQuery()).isEqualTo("/");
        assertThat(guard.parseUrl("http://example.com?x=1").pathAndQuery()).isEqualTo("/?x=1");
        assertThat(guard.parseUrl("http://bücher.example/").host().name()).isEqualTo("xn--bcher-kva.example");
        assertThat(guard.parseUrl("http://example.com/ü").pathAndQuery()).isEqualTo("/%C3%BC");
        assertThat(guard.parseUrl("http://93.184.216.34:8080/").host().literal()).isNotNull();
        assertThat(guard.parseUrl("https://[2606:4700:4700::1111]/").hostHeader()).startsWith("[2606:4700:4700:").endsWith("]");
        assertThat(guard.parseUrl("http://example.com:8080/x").hostHeader()).isEqualTo("example.com:8080");
    }

    @Test
    void dnsNamesResolvingToNonPublicAddressesAreBlocked() {
        resolver.on("to-private.example", "10.1.2.3")
                .on("to-loopback.example", "127.0.0.1")
                .on("to-meta.example", "169.254.169.254")
                .on("to-cgnat.example", "100.64.1.1")
                .on("to-ula.example", "fd12:3456::1")
                .on("to-v6loop.example", "::1")
                .on("to-mapped.example", "::ffff:10.0.0.1")
                .on("mixed.example", "93.184.216.34", "127.0.0.1")
                .on("mixed-v6.example", "2606:4700:4700::1111", "fe80::1");
        for (String name : new String[] {"to-private", "to-loopback", "to-meta", "to-cgnat", "to-ula",
                "to-v6loop", "to-mapped", "mixed", "mixed-v6"}) {
            var url = guard.parseUrl("http://" + name + ".example/");
            assertThatThrownBy(() -> guard.resolve(url.host()))
                    .as(name)
                    .isInstanceOf(ScanTargetException.class)
                    .satisfies(e -> assertThat(((ScanTargetException) e).reason()).isEqualTo("ADDRESS_BLOCKED"));
        }
    }

    @Test
    void publicNameResolvesOnceAndPutsIpv4First() throws Exception {
        resolver.on("ok.example", "2606:4700:4700::1111", "93.184.216.34", "93.184.216.34");
        var resolved = guard.resolve(guard.parseUrl("http://ok.example/").host());
        assertThat(resolved.addresses()).hasSize(2);
        assertThat(resolved.addresses().get(0).getHostAddress()).isEqualTo("93.184.216.34");
        assertThat(resolver.callsFor("ok.example")).isEqualTo(1);
    }

    @Test
    void unknownNameIsAnUnknownHost() {
        assertThatThrownBy(() -> guard.resolve(guard.parseUrl("http://nope.example/").host()))
                .isInstanceOf(UnknownHostException.class);
    }

    @Test
    void ipLiteralsNeverGoThroughTheResolver() throws Exception {
        guard.resolve(guard.parseUrl("http://93.184.216.34/").host());
        assertThat(resolver.calls).isEmpty();
    }
}

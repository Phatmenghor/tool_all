package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.features.catalog.scanner.dto.request.HttpScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.HttpScanResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

/** Regression tests from the security review: hostile redirect targets and rate-limit behaviour. */
class ScannerSecurityReviewTest {

    private HttpServer server;
    private int port;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        port = server.getAddress().getPort();
        server.createContext("/r", ex -> {
            String loc = ex.getRequestURI().getRawQuery().substring(2);
            loc = java.net.URLDecoder.decode(loc, java.nio.charset.StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Location", loc);
            ex.sendResponseHeaders(302, -1);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    /** Every spelling of a private target a malicious server may put in Location. */
    @ParameterizedTest
    @ValueSource(strings = {
        "//127.0.0.1/", "//10.0.0.1/x", "//[::1]/", "//localhost/", "///127.0.0.1/", "HTTP://127.0.0.1/", "hTtP://LOCALHOST/",
        "http://127.0.0.1:80@public.test/", "http://public.test@127.0.0.1/", "http://127.1/", "http://0/", "http://0x7f.1/",
        "http://[::ffff:7f00:1]/", "http://[::ffff:a00:1]/", "http://[fe80::1%25eth0]/", "http://[fd00:ec2::254]/",
        "http://169.254.169.254.:80/", "http://metadata.google.internal./", "http://１２７.０.０.１/", "http://127%2e0%2e0%2e1/",
        "http://public.test:22/", "http://public.test:6379/", "https://public.test:25/", "ftp://public.test/", "gopher://public.test/",
        "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "http:127.0.0.1", "http:/127.0.0.1", "http:\\\\127.0.0.1\\",
        "/\\127.0.0.1/", "\\\\127.0.0.1\\x", "http://public.test/\t@127.0.0.1", "http://[::1", "http://", "?x=http://127.0.0.1",
    })
    void hostileRedirectTargetsNeverGetConnected(String location) {
        ScannerRig rig = new ScannerRig(p -> p.setHttpPorts(List.of(80, 443, port)));
        rig.resolver.on("scan.test", "127.0.0.1").on("public.test", "93.184.216.34");
        HttpScanRequest r = new HttpScanRequest();
        r.setUrl("http://scan.test:" + port + "/r?l=" + java.net.URLEncoder.encode(location, java.nio.charset.StandardCharsets.UTF_8));
        HttpScanResponse res = rig.http.scan(r);
        // either the hop was refused, or the redirect only stayed on the (test-exempt) origin host: never a third host
        boolean refused = List.of("REDIRECT_BLOCKED", "REDIRECT_INVALID", "TOO_MANY_REDIRECTS", "RESPONSE_INVALID").contains(res.outcome());
        assertThat(refused || res.hops().stream().allMatch(h -> h.url().startsWith("http://scan.test:" + port + "/"))).isTrue();
        assertThat(res.hops()).allMatch(h -> h.remoteAddress() == null || h.remoteAddress().equals("127.0.0.1"));
        assertThat(res.hops()).noneMatch(h -> h.url().startsWith("http://public.test") && h.status() != null);
    }

    @Test
    void anAddressOverItsOwnLimitDoesNotUseUpTheGlobalBudget() {
        AtomicLong now = new AtomicLong(1_000);
        ScanLimiter limiter = new ScanLimiter(2, 5, now::get);
        limiter.check("a");
        limiter.check("a");
        for (int i = 0; i < 50; i++) {
            assertThatThrownBy(() -> limiter.check("a")).isInstanceOf(BusinessException.class);
        }
        // the abuser was refused 50 times, yet other clients still have their share of the global budget
        limiter.check("b");
        limiter.check("b");
        limiter.check("c");
    }

    @Test
    void clientAddressIgnoresForwardingHeadersSentByTheClient() {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setRemoteAddr("203.0.113.9");
        req.addHeader("X-Forwarded-For", "1.2.3.4, 5.6.7.8");
        req.addHeader("X-Real-IP", "9.9.9.9");
        req.addHeader("Forwarded", "for=8.8.8.8");
        req.addHeader("X-Client-IP", "7.7.7.7");
        req.addHeader("CF-Connecting-IP", "6.6.6.6");
        assertThat(ClientIpUtils.getClientIp(req)).isEqualTo("203.0.113.9");
    }
}

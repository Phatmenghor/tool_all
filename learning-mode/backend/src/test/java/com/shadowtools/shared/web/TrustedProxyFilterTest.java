package com.shadowtools.shared.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class TrustedProxyFilterTest {
    private final TrustedProxyFilter filter = new TrustedProxyFilter("127.0.0.1/32, ::1/128,10.0.0.0/8");

    @Test
    void headersFromAnUnlistedPeerAreIgnoredEvenOnAPrivateNetwork() throws Exception {
        // A Docker gateway or LAN client is private, but it is not a configured proxy.
        HttpServletRequest seen = pass("172.18.0.1", "https", "1.2.3.4");
        assertThat(seen.getRemoteAddr()).isEqualTo("172.18.0.1");
        assertThat(seen.isSecure()).isFalse();
    }

    @Test
    void aListedProxySuppliesTheClientAndScheme() throws Exception {
        HttpServletRequest seen = pass("10.0.0.5", "https", "203.0.113.7");
        assertThat(seen.getRemoteAddr()).isEqualTo("203.0.113.7");
        assertThat(seen.getScheme()).isEqualTo("https");
        assertThat(seen.isSecure()).isTrue();
    }

    @Test
    void entriesInventedByTheClientAreNotUsed() throws Exception {
        assertThat(pass("10.0.0.5", null, "6.6.6.6, 203.0.113.7").getRemoteAddr()).isEqualTo("203.0.113.7");
        assertThat(pass("127.0.0.1", null, "6.6.6.6, 203.0.113.7, 10.0.0.9").getRemoteAddr())
                .isEqualTo("203.0.113.7");
        assertThat(pass("::1", null, "2001:db8::42").getRemoteAddr()).isEqualTo("2001:db8::42");
    }

    @Test
    void anUnreadableEntryKeepsTheLastKnownAddress() throws Exception {
        assertThat(pass("10.0.0.5", null, "evil.example.org").getRemoteAddr()).isEqualTo("10.0.0.5");
        assertThat(pass("10.0.0.5", null, "999.1.1.1, 10.0.0.9").getRemoteAddr()).isEqualTo("10.0.0.9");
        assertThat(pass("10.0.0.5", null, null).getRemoteAddr()).isEqualTo("10.0.0.5");
    }

    @Test
    void noConfiguredProxyMeansNothingIsBelieved() throws Exception {
        MockHttpServletRequest request = request("127.0.0.1", null, "203.0.113.7");
        MockFilterChain chain = new MockFilterChain();
        new TrustedProxyFilter("").doFilter(request, new MockHttpServletResponse(), chain);
        assertThat(((HttpServletRequest) chain.getRequest()).getRemoteAddr()).isEqualTo("127.0.0.1");
    }

    @Test
    void aMistypedRangeStopsTheStart() {
        assertThatThrownBy(() -> new TrustedProxyFilter("10.0.0.0/99")).isInstanceOf(IllegalArgumentException.class);
    }

    private HttpServletRequest pass(String peer, String proto, String forwardedFor) throws Exception {
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request(peer, proto, forwardedFor), new MockHttpServletResponse(), chain);
        return (HttpServletRequest) chain.getRequest();
    }

    private static MockHttpServletRequest request(String peer, String proto, String forwardedFor) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/public/settings");
        request.setRemoteAddr(peer);
        if (proto != null) request.addHeader("X-Forwarded-Proto", proto);
        if (forwardedFor != null) request.addHeader("X-Forwarded-For", forwardedFor);
        return request;
    }
}

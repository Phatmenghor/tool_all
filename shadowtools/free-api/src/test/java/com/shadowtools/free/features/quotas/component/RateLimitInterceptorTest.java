package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.config.WebIntegrationProperties;
import com.shadowtools.free.shared.component.AccountBridge;
import com.shadowtools.free.shared.constant.HeaderNames;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RateLimitInterceptorTest {

    private static final String TOKEN = "test-bridge-token-0123456789-abcdefghij";

    private String scope(String address, String token) {
        RateLimiter limiter = mock(RateLimiter.class);
        WebIntegrationProperties web = mock(WebIntegrationProperties.class);
        when(web.getBridge()).thenReturn(TOKEN);
        var request = new MockHttpServletRequest("GET", "/x");
        request.setRemoteAddr(address);
        if (token != null) {
            request.addHeader(HeaderNames.SERVICE_TOKEN, token);
            request.addHeader(HeaderNames.ACCOUNT, "alice");
        }
        new RateLimitInterceptor(limiter, new AccountBridge(web)).preHandle(request, new MockHttpServletResponse(), this);
        ArgumentCaptor<String> scope = ArgumentCaptor.forClass(String.class);
        verify(limiter).consume(scope.capture());
        return scope.getValue();
    }

    @Test
    void websiteCallsCountPerAccountAndAWrongTokenCountsByAddress() {
        assertThat(scope("10.0.0.1", TOKEN)).startsWith("account alice ");
        assertThat(scope("10.0.0.1", "wrong")).startsWith("10.0.0.1 ");
    }

    @Test
    void anIpv6VisitorCountsByItsSlash64() {
        assertThat(scope("2001:db8:0:1::1", null)).isEqualTo(scope("2001:db8:0:1:ffff::2", null));
        assertThat(scope("2001:db8:0:2::1", null)).isNotEqualTo(scope("2001:db8:0:1::1", null));
    }
}

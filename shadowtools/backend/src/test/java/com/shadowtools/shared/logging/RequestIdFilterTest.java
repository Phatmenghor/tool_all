package com.shadowtools.shared.logging;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RequestIdFilterTest {

    private String idFor(String incoming) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/public/x");
        if (incoming != null) req.addHeader("X-Request-ID", incoming);
        MockHttpServletResponse res = new MockHttpServletResponse();
        new RequestIdFilter().doFilter(req, res, new MockFilterChain());
        return res.getHeader("X-Request-ID");
    }

    @Test
    void keepsAShortPlainIdForCorrelation() throws Exception {
        assertThat(idFor("req-2026.12_23-abc")).isEqualTo("req-2026.12_23-abc");
    }

    @ParameterizedTest
    @ValueSource(strings = {"abc def", "abc\u001b[31mred", "a%0d%0aInjected: 1", "<script>", "x;y", " ", "é"})
    void replacesAnIdThatCouldForgeLogLines(String hostile) throws Exception {
        assertThat(idFor(hostile)).isNotEqualTo(hostile).matches("[0-9a-f-]{36}");
    }

    @Test
    void replacesAnOverlongId() throws Exception {
        assertThat(idFor("A".repeat(65))).matches("[0-9a-f-]{36}");
        assertThat(idFor(null)).matches("[0-9a-f-]{36}");
    }
}

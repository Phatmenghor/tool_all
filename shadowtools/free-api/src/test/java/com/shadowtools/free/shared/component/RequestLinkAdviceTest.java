package com.shadowtools.free.shared.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.shadowtools.free.support.ApiTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.TestPropertySource;

/** With no configured public address, media links follow the address the API was called on. */
@TestPropertySource(properties = "app.web.public-url=")
class RequestLinkAdviceTest extends ApiTestSupport {
    private static final String PATH = "/api/v1/random/product-image?seed=1";

    @ParameterizedTest
    @CsvSource({
        "localhost:8082, , http://localhost:8082",
        "192.168.1.20:8082, , http://192.168.1.20:8082",
        "[::1]:8082, , http://[::1]:8082",
        "api.example.com, https, https://api.example.com",
        "api.example.com, ftp, http://api.example.com"
    })
    void linksUseTheCalledAddress(String host, String proto, String base) throws Exception {
        assertThat(thumbnail(host, proto)).isEqualTo(base + PATH);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "evil.example/path",
                "user@evil.example",
                "evil.example?x=1",
                "a.example, b.example",
                "a b",
                "host:99999",
                "[]"
            })
    void anUnsafeHostLeavesLinksRelative(String host) throws Exception {
        assertThat(thumbnail(host, null)).isEqualTo(PATH);
    }

    @Test
    void forwardedHostIsIgnoredAndTheAnswerIsNotCached() throws Exception {
        var response = mvc.perform(get("/api/v1/ecommerce/products/1")
                        .header("Host", "localhost:8082")
                        .header("X-Forwarded-Host", "other.example.com"))
                .andReturn()
                .getResponse();

        assertThat(JSON.readTree(response.getContentAsString()).path("data").path("thumbnail").asText())
                .isEqualTo("http://localhost:8082" + PATH);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
    }

    private String thumbnail(String host, String proto) throws Exception {
        var request = get("/api/v1/ecommerce/products/1").header("Host", host);
        if (proto != null) request.header("X-Forwarded-Proto", proto);
        String body = mvc.perform(request).andReturn().getResponse().getContentAsString();

        return JSON.readTree(body).path("data").path("thumbnail").asText();
    }
}

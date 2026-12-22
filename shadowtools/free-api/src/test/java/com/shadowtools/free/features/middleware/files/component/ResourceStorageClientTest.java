package com.shadowtools.free.features.middleware.files.component;

import com.shadowtools.free.config.MediaIntegrationProperties;
import com.shadowtools.free.exception.ApiException;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ResourceStorageClientTest {
    static final String BASE = "http://storage.internal";
    MockRestServiceServer server;
    ResourceStorageClient client;

    @BeforeEach
    void setUp() {
        var builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new ResourceStorageClient(props("secret-key"), builder.baseUrl(BASE).build());
    }

    static MediaIntegrationProperties props(String key) {
        return new MediaIntegrationProperties(
                BASE,
                "shadowtools",
                key,
                "https://cdn.example.com",
                Duration.ofSeconds(1),
                Duration.ofSeconds(1));
    }

    @Test
    void uploadSendsProjectKeyAndReturnsRelativeUrl() {
        server.expect(requestTo(BASE + "/api/v1/media/upload"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Project-Key", "secret-key"))
                .andRespond(
                        withSuccess(
                                "{\"success\":true,\"data\":{\"url\":\"/media/shadowtools/2026-12/abc\"}}",
                                MediaType.APPLICATION_JSON));
        assertThat(client.upload(new byte[] {1, 2, 3}, "1.png"))
                .isEqualTo("/media/shadowtools/2026-12/abc");
        server.verify();
    }

    @Test
    void uploadWithoutUrlIsBadGateway() {
        server.expect(requestTo(BASE + "/api/v1/media/upload"))
                .andRespond(
                        withSuccess("{\"success\":true,\"data\":{}}", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> client.upload(new byte[] {1}, "1.png"))
                .isInstanceOfSatisfying(
                        ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(502));
    }

    @Test
    void storageServerErrorIsBadGateway() {
        server.expect(requestTo(BASE + "/api/v1/media/upload"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
        assertThatThrownBy(() -> client.upload(new byte[] {1}, "1.png"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        e -> {
                            assertThat(e.getStatus()).isEqualTo(502);
                            assertThat(e.getMessage()).isEqualTo("STORAGE_ERROR");
                        });
    }

    @Test
    void missingKeyIsServiceUnavailable() {
        var unconfigured = new ResourceStorageClient(props(""), RestClient.create());
        assertThatThrownBy(() -> unconfigured.upload(new byte[] {1}, "1.png"))
                .isInstanceOfSatisfying(
                        ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(503));
    }

    @Test
    void deleteUsesUuidAndToleratesNotFound() {
        server.expect(requestTo(BASE + "/api/v1/media/abc"))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(header("X-Project-Key", "secret-key"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        client.delete("/media/shadowtools/2026-12/abc");
        server.verify();
    }

    @Test
    void deleteFailureIsBadGatewayButQuietDeleteSwallowsIt() {
        server.expect(ExpectedCount.times(2), requestTo(BASE + "/api/v1/media/abc"))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY));
        assertThatThrownBy(() -> client.delete("/media/p/m/abc")).isInstanceOf(ApiException.class);
        client.deleteQuietly("/media/p/m/abc");
    }

    @Test
    void publicUrlUsesPublicBaseAndSize() {
        assertThat(client.publicUrl("/media/p/m/abc", "o"))
                .isEqualTo("https://cdn.example.com/media/p/m/abc?size=o");
    }

    @Test
    void propertiesToStringHidesKey() {
        assertThat(props("secret-key").toString()).doesNotContain("secret-key");
    }
}

package com.shadowtools.features.middleware.files.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class ResourceStorageClientTest {
    private static final String BASE = "http://storage.internal";
    private static final String OK_BODY =
            """
            {"success":true,"message":"ok","data":{"urls":{
              "sm":"/media/shadowtools/2026-12/abc?size=sm",
              "md":"/media/shadowtools/2026-12/abc?size=md",
              "o":"/media/shadowtools/2026-12/abc"}}}
            """;

    private MockRestServiceServer server;
    private ResourceStorageClient client;

    @BeforeEach
    void setUp() {
        AppProperties.Media media = new AppProperties.Media();
        media.setMiddlewareUrl(BASE);
        media.setKey("secret-key");
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new ResourceStorageClient(media, builder);
    }

    @Test
    void uploadMultiSendsKeyAndReturnsAllSizes() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Project-Key", "secret-key"))
                .andRespond(withSuccess(OK_BODY, MediaType.APPLICATION_JSON));

        Map<String, String> urls = client.uploadMulti("a.png", "image/png", new byte[] {1, 2, 3});

        assertThat(urls)
                .containsEntry("o", "/media/shadowtools/2026-12/abc")
                .containsKeys("sm", "md");
        server.verify();
    }

    @Test
    void uploadSendsKeyAndReturnsTheSingleLink() {
        server.expect(requestTo(BASE + "/api/v1/media/upload"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Project-Key", "secret-key"))
                .andRespond(
                        withSuccess(
                                "{\"success\":true,\"data\":{\"url\":\"/media/shadowtools/2026-12/abc\"}}",
                                MediaType.APPLICATION_JSON));

        assertThat(client.upload("a.png", "image/png", new byte[] {1}, "SMALL"))
                .isEqualTo("/media/shadowtools/2026-12/abc");
        server.verify();
    }

    @Test
    void incompleteResponseIsBadGateway() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andRespond(
                        withSuccess(
                                "{\"success\":true,\"data\":{\"urls\":{\"o\":\"/media/x/y/z\"}}}",
                                MediaType.APPLICATION_JSON));

        assertStatus(HttpStatus.BAD_GATEWAY);
    }

    @Test
    void storageServerErrorIsBadGateway() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertStatus(HttpStatus.BAD_GATEWAY);
    }

    @Test
    void rejectedKeyIsBadGatewayNotUnauthorized() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED));

        assertStatus(HttpStatus.BAD_GATEWAY);
    }

    @Test
    void notAnImageIsBadRequest() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andRespond(withStatus(HttpStatus.UNPROCESSABLE_ENTITY));

        assertStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void tooLargeIsPayloadTooLarge() {
        server.expect(requestTo(BASE + "/api/v1/media/upload/multi"))
                .andRespond(withStatus(HttpStatus.PAYLOAD_TOO_LARGE));

        assertStatus(HttpStatus.PAYLOAD_TOO_LARGE);
    }

    @Test
    void unreachableStorageIsServiceUnavailable() {
        AppProperties.Media media = new AppProperties.Media();
        media.setMiddlewareUrl("http://127.0.0.1:1");
        media.setConnectTimeoutMs(200);
        media.setReadTimeoutMs(200);
        media.setKey("secret-key");
        AppProperties props = new AppProperties();
        props.setMedia(media);
        ResourceStorageClient down = new ResourceStorageClient(props);

        assertThatThrownBy(() -> down.uploadMulti("a.png", "image/png", new byte[] {1}))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    void deleteCallsStorageAndToleratesMissingImage() {
        UUID id = UUID.randomUUID();
        server.expect(requestTo(BASE + "/api/v1/media/" + id))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(header("X-Project-Key", "secret-key"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThatCode(() -> client.delete(id)).doesNotThrowAnyException();
        server.verify();
    }

    @Test
    void deleteFailureIsBadGateway() {
        UUID id = UUID.randomUUID();
        server.expect(requestTo(BASE + "/api/v1/media/" + id))
                .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> client.delete(id))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_GATEWAY));
    }

    private void assertStatus(HttpStatus expected) {
        assertThatThrownBy(() -> client.uploadMulti("a.png", "image/png", new byte[] {1}))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(expected));
    }
}

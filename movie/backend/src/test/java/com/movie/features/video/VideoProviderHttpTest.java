package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.middleware.providers.component.VideoProviderHttp;
import com.movie.support.Props;
import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Outbound provider HTTP helper against a loopback server. */
class VideoProviderHttpTest {
    private final VideoProviderHttp http = new VideoProviderHttp(new ObjectMapper(), Props.video());
    private final List<String> received = new ArrayList<>();
    private HttpServer server;
    private String base;

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/ok",
                exchange -> {
                    received.add(
                            exchange.getRequestMethod()
                                    + " "
                                    + exchange.getRequestHeaders().getFirst("Authorization")
                                    + " "
                                    + exchange.getRequestHeaders().getFirst("Content-Type")
                                    + " "
                                    + new String(
                                            exchange.getRequestBody().readAllBytes(),
                                            StandardCharsets.UTF_8));
                    var body = "{\"video_id\":\"abc\"}".getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(200, body.length);
                    exchange.getResponseBody().write(body);
                    exchange.close();
                });
        server.createContext(
                "/fail",
                exchange -> {
                    exchange.sendResponseHeaders(500, -1);
                    exchange.close();
                });
        server.createContext(
                "/huge",
                exchange -> {
                    var body = "x".repeat(300 * 1024).getBytes(StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(200, body.length);
                    exchange.getResponseBody().write(body);
                    exchange.close();
                });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void getReadsStatusAndBodyWithoutFollowingRedirects() throws Exception {
        var response = http.get(URI.create(base + "/ok"), false);

        assertEquals(200, response.getStatusCode());
        assertTrue(response.getBody().contains("video_id"));
        assertEquals(500, http.get(URI.create(base + "/fail"), false).getStatusCode());
        assertThrows(IOException.class, () -> http.get(URI.create(base + "/huge"), false));
    }

    @Test
    void getBlocksNonHttpsAndPrivateTargetsWhenChecked() {
        assertThrows(ResponseStatusException.class, () -> http.get(URI.create(base + "/ok"), true));
        assertThrows(
                ResponseStatusException.class,
                () -> http.get(URI.create("https://127.0.0.1/ok"), true));
        var privateDns =
                new VideoProviderHttp(new ObjectMapper(), Props.video()) {
                    @Override
                    protected InetAddress[] resolveHost(String host)
                            throws UnknownHostException {
                        return new InetAddress[] {
                            InetAddress.getByName("10.0.0.5")
                        };
                    }
                };
        assertThrows(
                ResponseStatusException.class,
                () -> privateDns.get(URI.create("https://peertube.example.org/api/v1/config"), true));
    }

    @Test
    void postVariantsSendTheirBodiesAndTokens() throws Exception {
        assertEquals("abc", http.required(http.post(URI.create(base + "/ok"), "tok"), "video_id"));
        http.postForm(URI.create(base + "/ok"), "a=b");
        http.postJson(URI.create(base + "/ok"), null, Map.of("k", "v"));

        assertEquals("POST Bearer tok null ", received.get(0));
        assertEquals("POST null application/x-www-form-urlencoded a=b", received.get(1));
        assertEquals("POST null application/json {\"k\":\"v\"}", received.get(2));
    }

    @Test
    void multipartUploadsTheFileWithAFixedName() throws Exception {
        var file = new MockMultipartFile("file", "secret-name.mp4", "video/mp4", "DATA".getBytes());
        var request =
                http.multipart(
                        URI.create(base + "/ok"),
                        Map.of("name", "Title"),
                        "videofile",
                        file,
                        "tok");

        http.sendUpload(request);

        var body = received.getFirst();
        assertTrue(body.startsWith("POST Bearer tok multipart/form-data; boundary=ShadowMovies-"));
        assertTrue(body.contains("name=\"name\""));
        assertTrue(body.contains("filename=\"video.mp4\""));
        assertTrue(!body.contains("secret-name"));
        assertTrue(body.contains("DATA"));
    }

    @Test
    void failedOrOversizedUploadResponsesAreBadGateway() {
        var failed =
                assertThrows(
                        ResponseStatusException.class,
                        () -> http.post(URI.create(base + "/fail"), null));
        var huge =
                assertThrows(
                        ResponseStatusException.class,
                        () -> http.post(URI.create(base + "/huge"), null));

        assertEquals(502, failed.getStatusCode().value());
        assertEquals(502, huge.getStatusCode().value());
    }

    @Test
    void requiredRejectsMissingValues() throws Exception {
        var node = new ObjectMapper().readTree("{\"a\":\" \"}");

        assertEquals(
                502,
                assertThrows(ResponseStatusException.class, () -> http.required(node, "a"))
                        .getStatusCode()
                        .value());
        assertEquals(
                502,
                assertThrows(ResponseStatusException.class, () -> http.required(node, "missing"))
                        .getStatusCode()
                        .value());
    }

    @Test
    void dailymotionUploadUrlsMustBeOfficialPublicHttpsHosts() {
        for (String bad :
                new String[] {
                    "http://upload.dailymotion.com/x",
                    "https://evil.example/x",
                    "https://dailymotion.com.evil.example/x",
                    "https://upload.dailymotion.com:8443/x"
                }) {
            assertEquals(
                    502,
                    assertThrows(
                                    ResponseStatusException.class,
                                    () -> http.dailymotionUploadUri(bad),
                                    bad)
                            .getStatusCode()
                            .value());
        }
    }
}

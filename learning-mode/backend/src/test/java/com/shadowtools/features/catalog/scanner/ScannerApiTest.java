package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.exception.GlobalExceptionHandler;
import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.features.catalog.scanner.controller.PublicScanController;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.List;

/** Controller contract: envelope, validation errors, blocked targets, rate limit. */
class ScannerApiTest {

    private HttpServer server;
    private int port;
    private MockMvc mvc;

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        port = server.getAddress().getPort();
        server.createContext("/", ex -> {
            byte[] body = "ok".getBytes();
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        ScannerRig rig = new ScannerRig();
        rig.resolver.on("scan.test", "127.0.0.1");
        rig.props.setHttpPorts(List.of(80, 443, port));
        PublicScanController controller =
                new PublicScanController(rig.http, rig.tls, rig.dns, new ScanLimiter(20, 100, System::currentTimeMillis));
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
    }

    private String http(String body) throws Exception {
        return mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    void successUsesTheApiEnvelope() throws Exception {
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"http://scan.test:" + port + "/\",\"method\":\"GET\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.outcome").value("OK"))
                .andExpect(jsonPath("$.data.status").value(200))
                .andExpect(jsonPath("$.data.protocol").value("HTTP/1.1"))
                .andExpect(jsonPath("$.data.hops.length()").value(1))
                .andExpect(jsonPath("$.data.timing.totalMs").exists())
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void validationErrorsAreFieldBasedAndNeverEchoTheValue() throws Exception {
        String[] bodies = {
            "{}",
            "{\"url\":\"\"}",
            "{\"url\":\"http://secret-host.example/\",\"method\":\"POST\"}",
            "{\"url\":\"http://secret-host.example/\",\"maxRedirects\":6}",
            "{\"url\":\"http://secret-host.example/\",\"maxRedirects\":-1}",
            "{\"url\":\"http://secret-host.example/\",\"headers\":{\"Cookie\":\"a=b\"}}",
            "{\"url\":\"http://secret-host.example/\",\"headers\":{\"Authorization\":\"Bearer x\"}}",
            "{\"url\":\"http://secret-host.example/\",\"headers\":{\"Host\":\"evil\"}}",
            "{\"url\":\"http://secret-host.example/\",\"headers\":{\"User-Agent\":\"a\\r\\nX-Evil: 1\"}}",
            "{\"url\":\"http://secret-host.example/\",\"bodyLimit\":99999}",
        };
        for (String body : bodies) {
            String response = http(body);
            assertThat(response).as(body).contains("\"success\":false").contains("VALIDATION_ERROR");
            assertThat(response).as(body).doesNotContain("secret-host").doesNotContain("Bearer");
        }
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("not json"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/public/scan/tls").contentType(MediaType.APPLICATION_JSON).content("{\"host\":\"a.example\",\"port\":70000}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("VALIDATION_ERROR"));
        mvc.perform(post("/api/v1/public/scan/dns").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"a.example\",\"types\":[\"ANY\"]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void nullMethodAndNullRecordTypeAreNeverAServerError() throws Exception {
        // review finding: {"method":null} and {"types":[null]} used to end in a 500
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"http://scan.test:" + port + "/\",\"method\":null}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.outcome").value("OK"));
        mvc.perform(post("/api/v1/public/scan/dns").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"a.example\",\"types\":[null]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("VALIDATION_ERROR"));
    }

    @Test
    void blockedTargetsAre403WithAFixedMessage() throws Exception {
        for (String url : new String[] {"http://127.0.0.1/", "http://localhost/", "http://169.254.169.254/latest/meta-data/",
                "http://[::1]/", "http://2130706433/", "ftp://example.com/", "http://u:p@example.com/", "http://example.com:22/"}) {
            mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"" + url + "\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.success").value(false))
                    .andExpect(jsonPath("$.message").value("That target cannot be scanned."))
                    .andExpect(jsonPath("$.data.errorCode").value("TARGET_NOT_ALLOWED"))
                    .andExpect(jsonPath("$.data.details.reason").exists());
        }
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"example.com\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("INVALID_TARGET"));
        mvc.perform(post("/api/v1/public/scan/tls").contentType(MediaType.APPLICATION_JSON).content("{\"host\":\"10.0.0.1\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/public/scan/dns").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"localhost\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void inProcessRateLimitAnswers429() throws Exception {
        for (int i = 0; i < 20; i++) {
            mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"http://10.0.0.1/\"}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"http://10.0.0.1/\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.data.errorCode").value("RATE_LIMITED"));
    }
}

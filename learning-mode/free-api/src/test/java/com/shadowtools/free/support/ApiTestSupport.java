package com.shadowtools.free.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.free.config.WebIntegrationProperties;
import java.beans.ConstructorProperties;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Value;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/** Shared H2 context, key creation and envelope-checking helpers for endpoint tests. */
@SpringBootTest(
        properties =
                "spring.datasource.url=jdbc:h2:mem:endpoints;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
@AutoConfigureMockMvc
public abstract class ApiTestSupport {
    protected static final ObjectMapper JSON = new ObjectMapper();

    @Autowired protected WebIntegrationProperties web;
    @Autowired protected MockMvc mvc;
    @Autowired protected JdbcTemplate db;

    /** Removes rate-limit pressure so a test can issue many calls with one key. */
    @BeforeEach
    void relaxLimits() {
        db.update(
                "update policy set guest_minute=1000000,guest_day=1000000,key_minute=1000000,"
                        + "key_day=1000000,video_minute=1000000,max_keys=5,max_records=1000,"
                        + "maintenance=false,ecommerce=true,movie=true where id=1");
        db.update("delete from counters");
    }

    /** One request: headers are optional, the status is asserted against the envelope. */
    protected final class Call {
        private final String method;
        private final String path;
        private String key;
        private String owner;
        private String token;
        private Object body;

        Call(String method, String path) {
            this.method = method;
            this.path = path;
        }

        public Call key(String value) {
            key = value;
            return this;
        }

        public Call owner(String value) {
            owner = value;
            return this;
        }

        public Call token(String value) {
            token = value;
            return this;
        }

        public Call body(Object value) {
            body = value;
            return this;
        }

        /** Performs the call and checks the status and the success flag of the envelope. */
        public JsonNode expect(int status) throws Exception {
            MockHttpServletRequestBuilder req =
                    request(HttpMethod.valueOf(method), "/api/v1/" + path);
            if (key != null) req.header("X-API-Key", key);
            if (token != null) req.header("Authorization", "Bearer " + token);
            if (owner != null)
                req.header("X-Account", owner).header("X-Service-Token", web.getBridge());
            if (body != null)
                req.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(body));
            var response = mvc.perform(req).andReturn().getResponse();
            String text = response.getContentAsString();
            assertThat(response.getStatus())
                    .as("%s %s -> %s", method, path, text)
                    .isEqualTo(status);
            String type = String.valueOf(response.getContentType());
            if (status < 300 && !type.contains("json"))
                return JSON.createObjectNode().put("binary", type);
            JsonNode tree = JSON.readTree(text);
            assertThat(tree.path("success").asBoolean()).as(text).isEqualTo(status < 300);
            if (status >= 300) {
                assertThat(tree.path("errorCode").asText()).as(text).isNotEmpty();
                assertThat(text).doesNotContain("Exception").doesNotContain("\tat ");
            }
            return tree;
        }
    }

    protected Call call(String method, String path) {
        return new Call(method, path);
    }

    /** Creates an API key for a fresh owner and returns its id and secret. */
    protected TestKey newKey() throws Exception {
        String owner = "owner-" + System.nanoTime();
        return newKey(owner);
    }

    protected TestKey newKey(String owner) throws Exception {
        JsonNode data =
                call("POST", "api-keys")
                        .owner(owner)
                        .body(Map.of("name", "test"))
                        .expect(201)
                        .path("data");
        return new TestKey(owner, data.path("id").asLong(), data.path("secret").asText());
    }

    /** A created key together with the owner that manages it. */
    @Value
    @AllArgsConstructor(onConstructor_ = @ConstructorProperties({"owner", "id", "secret"}))
    public static class TestKey {
        String owner;
        long id;
        String secret;

        public String path() {
            return "api-keys/" + id;
        }
    }
}

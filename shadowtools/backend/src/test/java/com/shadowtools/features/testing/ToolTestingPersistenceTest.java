package com.shadowtools.features.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.testing.service.ToolTestingService;
import com.shadowtools.support.AbstractApiTest;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;

/** What one application saves, a newly started one (new beans, connections and caches) reads back. */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ToolTestingPersistenceTest extends AbstractApiTest {

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 0, 7};

    private static ToolTestingService writer;
    private static UUID toolId;
    private static JsonNode savedDetail;
    private static JsonNode savedHistory;

    @Autowired private ToolTestingService service;

    private JsonNode data(String path) throws Exception {
        var r = mvc.perform(admin(get("/api/v1/admin/tool-testing/" + toolId + path))).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(200);
        return json.readTree(r.getContentAsString(StandardCharsets.UTF_8)).path("data");
    }

    @Test
    @Order(1)
    @DirtiesContext(methodMode = DirtiesContext.MethodMode.AFTER_METHOD)
    void save() throws Exception {
        writer = service;
        toolId = jdbc.queryForObject("select id from tool_definitions where is_deleted = false "
                + "order by slug limit 1 offset 180", UUID.class);
        String url = "/api/v1/admin/tool-testing/" + toolId;
        var review = Map.of("version", data("").path("version").asLong(), "status", "FAILED",
                "remarks", "រក្សាទុក persisted", "severity", "HIGH", "retestRequired", true);
        assertThat(mvc.perform(admin(put(url + "/manual")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(review))).andReturn().getResponse().getStatus()).isEqualTo(200);
        assertThat(mvc.perform(admin(multipart(url + "/attachment")
                .file(new MockMultipartFile("file", "a.png", "image/png", PNG))))
                .andReturn().getResponse().getStatus()).isEqualTo(200);
        savedDetail = data("");
        savedHistory = data("/history");
    }

    @Test
    @Order(2)
    void readBackAfterARestart() throws Exception {
        assertThat(service).as("a new application context").isNotSameAs(writer);
        assertThat(data("")).isEqualTo(savedDetail);
        assertThat(savedDetail.path("manualStatus").asText()).isEqualTo("FAILED");
        assertThat(savedDetail.path("retestRequired").asBoolean()).isTrue();
        assertThat(savedDetail.path("hasAttachment").asBoolean()).isTrue();
        assertThat(data("/history")).isEqualTo(savedHistory).hasSize(1);
        assertThat(mvc.perform(admin(get("/api/v1/admin/tool-testing/" + toolId + "/attachment")))
                .andReturn().getResponse().getContentAsByteArray()).isEqualTo(PNG);
    }
}

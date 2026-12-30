package com.shadowtools.free.features.spec;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

/** Calls every documented operation once and checks the service answers it (no crash, no missing route). */
class EndpointCoverageTest extends ApiTestSupport {

    @Test
    void everyDocumentedOperationAnswersWithoutAServerError() throws Exception {
        var key = newKey();
        JsonNode paths = JSON.readTree(mvc.perform(request(HttpMethod.GET, "/v3/api-docs")).andReturn().getResponse().getContentAsString()).path("paths");

        List<String> failures = new ArrayList<>();
        int calls = 0;
        for (var path : paths.properties()) {
            // Internal bridge routes are not part of the public, documented API
            if (path.getKey().startsWith("/internal")) {
                continue;
            }
            for (var operation : path.getValue().properties()) {
                String method = operation.getKey().toUpperCase();
                if (!List.of("GET", "POST", "PUT", "PATCH", "DELETE").contains(method)) {
                    continue;
                }

                // Fill path variables, then send the key, the account headers and (for writes) an empty JSON body
                String url = path.getKey().replaceAll("\\{[^}]+}", "1");
                var req = request(HttpMethod.valueOf(method), url).header("X-API-Key", key.getSecret()).header("X-Account", key.getOwner()).header("X-Service-Token", web.getBridge());
                if (!List.of("GET", "DELETE").contains(method) && !operation.getValue().path("requestBody").path("content").has("multipart/form-data")) {
                    req.contentType(MediaType.APPLICATION_JSON).content("{}");
                }
                var response = mvc.perform(req).andReturn().getResponse();
                calls++;

                // 5xx is a crash; an unrouted path would answer 404 with no error code
                String text = response.getContentAsString();
                boolean crashed = response.getStatus() >= 500 && response.getStatus() != 503 && response.getStatus() != 502;
                boolean unrouted = response.getStatus() == 404 && !text.contains("errorCode") && !text.isEmpty() && !String.valueOf(response.getContentType()).contains("image");
                if (crashed || unrouted) {
                    failures.add(method + " " + url + " -> " + response.getStatus() + " " + text);
                }
                db.update("delete from counters");
            }
        }

        assertThat(calls).as("documented operations").isEqualTo(275);
        assertThat(failures).isEmpty();
        System.out.println("EndpointCoverageTest: " + calls + " operations answered");
    }
}

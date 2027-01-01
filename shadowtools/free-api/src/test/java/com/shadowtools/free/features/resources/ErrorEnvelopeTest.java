package com.shadowtools.free.features.resources;

import com.shadowtools.free.support.ApiTestSupport;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Every kind of failure answers with a proper status and the standard envelope. */
class ErrorEnvelopeTest extends ApiTestSupport {
    @Test
    void unknownRouteIsNotFound() throws Exception {
        mvc.perform(MockMvcRequestBuilders.get("/api/v1/nope/nothing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
    }

    @Test
    void wrongMethodIsMethodNotAllowed() throws Exception {
        mvc.perform(MockMvcRequestBuilders.post("/api/v1/sandbox/usage"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.errorCode").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void malformedJsonAndBadIdsAreBadRequests() throws Exception {
        var key = newKey().getSecret();
        mvc.perform(
                        MockMvcRequestBuilders.post("/api/v1/ecommerce/products")
                                .header("X-API-Key", key)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{broken"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_INPUT"));
        mvc.perform(
                        MockMvcRequestBuilders.get("/api/v1/ecommerce/products/abc")
                                .header("X-API-Key", key))
                .andExpect(status().isBadRequest());
    }

    @Test
    void emptyQueryParametersAreIgnored() throws Exception {
        var key = newKey().getSecret();
        mvc.perform(
                        MockMvcRequestBuilders.get(
                                        "/api/v1/ecommerce/products?search=&sort=&order=&page=&size="
                                                + "&fields=&status=&minPrice=&startDate=&categoryId=")
                                .header("X-API-Key", key))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isNotEmpty())
                .andExpect(jsonPath("$.pagination.page").exists());
        call("GET", "api-keys?status=&search=").owner(newKey().getOwner()).expect(200);
    }

    @Test
    void wrongContentTypeIsUnsupported() throws Exception {
        var key = newKey().getSecret();
        mvc.perform(
                        MockMvcRequestBuilders.post("/api/v1/ecommerce/products")
                                .header("X-API-Key", key)
                                .contentType(MediaType.TEXT_PLAIN)
                                .content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.errorCode").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @Test
    void missingUploadPartIsBadRequest() throws Exception {
        var key = newKey().getSecret();
        mvc.perform(
                        MockMvcRequestBuilders.multipart("/api/v1/files/upload")
                                .header("X-API-Key", key))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON));
    }

    @Test
    void invalidBodiesNeverProduceServerErrors() throws Exception {
        var key = newKey().getSecret();
        for (Object body :
                new Object[] {Map.of("name", 5), Map.of("nope", 1), List.of(1)})
            mvc.perform(
                            MockMvcRequestBuilders.post("/api/v1/ecommerce/products")
                                    .header("X-API-Key", key)
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(JSON.writeValueAsString(body)))
                    .andExpect(status().is4xxClientError());
    }
}

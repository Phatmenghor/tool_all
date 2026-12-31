package com.shadowtools.features.catalog.scanner;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Whole Spring context: wiring, public access without a token, envelope and error handling. */
class ScannerStackTest extends AbstractApiTest {

    @Test
    void publicWithoutTokenBlockedTargetIs403() throws Exception {
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"url\":\"http://169.254.169.254/latest/meta-data/\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.data.errorCode").value("TARGET_NOT_ALLOWED"));
        mvc.perform(post("/api/v1/public/scan/tls").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"host\":\"127.0.0.1\",\"port\":443}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/public/scan/dns").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"localhost\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void publicValidationErrorIs400() throws Exception {
        mvc.perform(post("/api/v1/public/scan/http").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("VALIDATION_ERROR"));
    }

    @Test
    void getIsNotSupported() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/public/scan/http"))
                .andExpect(status().isMethodNotAllowed());
    }
}

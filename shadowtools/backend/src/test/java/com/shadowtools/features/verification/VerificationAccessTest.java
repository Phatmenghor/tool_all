package com.shadowtools.features.verification;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VerificationAccessTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void anonymousVisitorsAreRefused() throws Exception {
        mvc.perform(get("/api/v1/admin/verification/status")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/admin/verification/pause").contentType(MediaType.APPLICATION_JSON)
                .content("{\"paused\":true}")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser
    void ordinaryUsersAreRefused() throws Exception {
        mvc.perform(get("/api/v1/admin/verification/status")).andExpect(status().isForbidden());
    }
}

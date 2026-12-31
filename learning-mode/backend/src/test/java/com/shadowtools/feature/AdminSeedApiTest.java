package com.shadowtools.feature;

import static com.shadowtools.support.AbstractApiTest.ADMIN_EMAIL;
import static com.shadowtools.support.AbstractApiTest.ADMIN_PASSWORD;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.init.AdminInitializer;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

// Own H2 database; a PostgreSQL run (TEST_DB_URL) uses that database instead, as every other API test does.
@SpringBootTest(
        properties =
                "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:admin_seed;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1}")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminSeedApiTest {
    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private AdminInitializer adminInitializer;
    @Autowired private UserRepository users;
    @Autowired private PasswordEncoder passwordEncoder;

    @Test
    void seededAdminCanLogInWithDefaultCredentials() throws Exception {
        mvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of(
                                                        "email", ADMIN_EMAIL,
                                                        "password", ADMIN_PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.data.user.role").value("ADMIN"));
    }

    @Test
    @Transactional
    void seedingAgainPreservesChangedAdminPassword() {
        var admin = users.findByEmailIgnoreCaseAndIsDeletedFalse(ADMIN_EMAIL).orElseThrow();
        String updatedHash = passwordEncoder.encode("ChangedAdminPass123!");
        admin.setPassword(updatedHash);
        users.saveAndFlush(admin);

        adminInitializer.run(new DefaultApplicationArguments());

        assertThat(users.findByEmailIgnoreCaseAndIsDeletedFalse(ADMIN_EMAIL))
                .hasValueSatisfying(
                        account -> assertThat(account.getPassword()).isEqualTo(updatedHash));
    }
}

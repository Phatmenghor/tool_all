package com.shadowtools.feature;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier;
import com.shadowtools.features.platform.middleware.google.service.GoogleTokenVerifier.GoogleIdentity;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

/** "Continue with Google" with the Google token verifier mocked (no network). */
class GoogleAuthTest extends AbstractApiTest {

    @MockitoBean GoogleTokenVerifier verifier;

    private MvcResult google(String token) throws Exception {
        return mvc.perform(
                        post("/api/v1/auth/google")
                                .contentType(APPLICATION_JSON)
                                .content(json.writeValueAsString(Map.of("idToken", token))))
                .andReturn();
    }

    private MvcResult passwordLogin(String email, String password) throws Exception {
        return mvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of("email", email, "password", password))))
                .andReturn();
    }

    private void identity(String token, String sub, String email) {
        when(verifier.verify(token))
                .thenReturn(
                        new GoogleIdentity(
                                sub, email, "Google Person", "https://img.test/" + sub + ".png"));
    }

    @Test
    void newGoogleUserSignsUp() throws Exception {
        String email = "g-" + uid() + "@gmail.test", sub = "sub-" + uid();
        identity("tok-new", sub, email.toUpperCase());
        MvcResult r = google("tok-new");
        assertEquals(200, r.getResponse().getStatus(), r.getResponse().getContentAsString());
        JsonNode d = body(r).path("data");
        JsonNode u = d.path("user");
        assertEquals(email, u.path("email").asText());
        assertEquals("GOOGLE", u.path("authProvider").asText());
        assertFalse(u.path("hasPassword").asBoolean());
        assertTrue(u.path("emailVerified").asBoolean());
        assertTrue(u.path("googleLinked").asBoolean());
        assertEquals("https://img.test/" + sub + ".png", u.path("avatarUrl").asText());
        assertEquals("Google Person", u.path("fullName").asText());
        // the returned JWT really works
        mvc.perform(bearer(get("/api/v1/users/profile"), d.path("accessToken").asText()))
                .andExpect(status().isOk());
        // signing in again finds the same account by google sub
        assertEquals(
                u.path("id").asText(),
                body(google("tok-new")).path("data").path("user").path("id").asText());
    }

    @Test
    void linkingUnverifiedEmailDisablesOldPasswordAndRevokesSessions() throws Exception {
        Map<String, String> local = newUser();
        JsonNode oldSession = body(passwordLogin(local.get("email"), "UserPass123!")).path("data");
        identity("tok-claim", "sub-" + uid(), local.get("email"));
        JsonNode claimed = body(google("tok-claim")).path("data");

        assertEquals(local.get("id"), claimed.path("user").path("id").asText());
        assertEquals("GOOGLE", claimed.path("user").path("authProvider").asText());
        assertFalse(claimed.path("user").path("hasPassword").asBoolean());
        assertTrue(claimed.path("user").path("emailVerified").asBoolean());
        assertEquals(401, passwordLogin(local.get("email"), "UserPass123!").getResponse().getStatus());
        mvc.perform(bearer(get("/api/v1/users/profile"), local.get("token")))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/refresh").contentType(APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "refreshToken", oldSession.path("refreshToken").asText()))))
                .andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/users/profile"), claimed.path("accessToken").asText()))
                .andExpect(status().isOk());
    }

    @Test
    void verifiedLocalUserLinksGoogleAndKeepsPassword() throws Exception {
        Map<String, String> local = newUser();
        jdbc.update("UPDATE users SET email_verified = true WHERE id = ?",
                java.util.UUID.fromString(local.get("id")));
        identity("tok-link", "sub-" + uid(), local.get("email"));
        JsonNode u = body(google("tok-link")).path("data").path("user");
        assertEquals(local.get("id"), u.path("id").asText());
        assertEquals("BOTH", u.path("authProvider").asText());
        assertTrue(u.path("hasPassword").asBoolean());
        assertTrue(u.path("googleLinked").asBoolean());
        assertEquals(
                200, passwordLogin(local.get("email"), "UserPass123!").getResponse().getStatus());
    }

    @Test
    void googleOnlyUserMustSetPasswordBeforePasswordLogin() throws Exception {
        String email = "go-" + uid() + "@gmail.test";
        identity("tok-only", "sub-" + uid(), email);
        JsonNode d = body(google("tok-only")).path("data");
        MvcResult denied = passwordLogin(email, "anything-123");
        assertEquals(401, denied.getResponse().getStatus());
        assertTrue(denied.getResponse().getContentAsString().contains("GOOGLE_ONLY_ACCOUNT"));
        // registering the same email gives the clear Google hint
        MvcResult reg =
                mvc.perform(
                                post("/api/v1/auth/register")
                                        .contentType(APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of(
                                                                "email",
                                                                email,
                                                                "fullName",
                                                                "X",
                                                                "password",
                                                                "NewPass1234!"))))
                        .andReturn();
        assertEquals(409, reg.getResponse().getStatus());
        assertTrue(reg.getResponse().getContentAsString().contains("sign in with Google"));
        // set a first password without a current one
        mvc.perform(
                        bearer(
                                post("/api/v1/users/change-password")
                                        .contentType(APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of("newPassword", "BrandNew1234!"))),
                                d.path("accessToken").asText()))
                .andExpect(status().isOk());
        MvcResult ok = passwordLogin(email, "BrandNew1234!");
        assertEquals(200, ok.getResponse().getStatus());
        assertEquals("BOTH", body(ok).path("data").path("user").path("authProvider").asText());
        assertEquals(200, google("tok-only").getResponse().getStatus()); // Google still works too
        // once a password exists the current one is required again
        mvc.perform(
                        bearer(
                                post("/api/v1/users/change-password")
                                        .contentType(APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of("newPassword", "Another12345!"))),
                                body(ok).path("data").path("accessToken").asText()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rejectsSuspendedUnverifiedAndInvalidTokens() throws Exception {
        // invalid token
        when(verifier.verify("bad"))
                .thenThrow(
                        BusinessException.unauthorized(
                                "The Google sign-in token is invalid or has expired. Please try"
                                        + " again.",
                                "INVALID_GOOGLE_TOKEN"));
        assertEquals(401, google("bad").getResponse().getStatus());
        // unverified email
        when(verifier.verify("unverified"))
                .thenThrow(
                        BusinessException.unauthorized(
                                "Your Google email address is not verified.",
                                "GOOGLE_EMAIL_NOT_VERIFIED"));
        assertEquals(401, google("unverified").getResponse().getStatus());
        // not configured -> 503
        when(verifier.verify("noconf"))
                .thenThrow(
                        BusinessException.serviceUnavailable(
                                "Google sign-in is not configured on this server.",
                                "GOOGLE_NOT_CONFIGURED"));
        assertEquals(503, google("noconf").getResponse().getStatus());
        // blank credential fails validation
        assertEquals(400, google("").getResponse().getStatus());
        // suspended user: the account is disabled by an admin, then Google sign-in must be refused
        Map<String, String> u = newUser();
        mvc.perform(
                        admin(put("/api/v1/admin/users/" + u.get("id")))
                                .contentType(APPLICATION_JSON)
                                .content(json.writeValueAsString(Map.of("status", "INACTIVE"))))
                .andExpect(status().isOk());
        identity("tok-susp", "sub-" + uid(), u.get("email"));
        MvcResult r = google("tok-susp");
        assertEquals(403, r.getResponse().getStatus(), r.getResponse().getContentAsString());
        assertTrue(r.getResponse().getContentAsString().contains("ACCOUNT_DISABLED"));
    }
}

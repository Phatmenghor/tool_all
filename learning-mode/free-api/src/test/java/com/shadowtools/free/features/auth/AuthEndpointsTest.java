package com.shadowtools.free.features.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

/** Every /api/v1/auth endpoint, including the registration to reset-password journey. */
class AuthEndpointsTest extends ApiTestSupport {
    static final String PASSWORD = "correct-horse-1";
    TestKey key;
    Map<String, String> creds;

    @BeforeEach
    void register() throws Exception {
        key = newKey();
        creds = Map.of("username", "tester", "email", "test@example.com", "password", PASSWORD);
        JsonNode user =
                call("POST", "auth/register")
                        .key(key.getSecret())
                        .body(creds)
                        .expect(201)
                        .path("data");
        assertThat(user.path("roleId").asInt()).isEqualTo(2);
        assertThat(user.has("password")).isFalse();
    }

    JsonNode login() throws Exception {
        return call("POST", "auth/login").key(key.getSecret()).body(creds).expect(200).path("data");
    }

    @Test
    void registerRejectsDuplicatesInvalidProfilesAndMissingKey() throws Exception {
        call("POST", "auth/register").key(key.getSecret()).body(creds).expect(409);
        call("POST", "auth/register")
                .key(key.getSecret())
                .body(Map.of("username", "ab", "email", "x@example.com", "password", PASSWORD))
                .expect(400);
        call("POST", "auth/register")
                .key(key.getSecret())
                .body(Map.of("username", "other", "email", "x@example.com", "password", "short"))
                .expect(400);
        call("POST", "auth/register")
                .key(key.getSecret())
                .body(
                        Map.of(
                                "username",
                                "other",
                                "email",
                                "x@example.com",
                                "password",
                                PASSWORD,
                                "roleId",
                                1))
                .expect(400);
        call("POST", "auth/register").body(creds).expect(401);
    }

    @Test
    void loginIssuesTokensAndRejectsBadCredentials() throws Exception {
        JsonNode session = login();
        assertThat(session.path("accessToken").asText()).isNotBlank();
        assertThat(session.path("refreshToken").asText()).isNotBlank();
        call("POST", "auth/login")
                .key(key.getSecret())
                .body(Map.of("username", "tester", "password", "wrong-password"))
                .expect(401);
        call("POST", "auth/login")
                .key(key.getSecret())
                .body(Map.of("username", "ghost", "password", PASSWORD))
                .expect(401);
    }

    @Test
    void meRequiresAValidTokenForTheSameKey() throws Exception {
        String token = login().path("accessToken").asText();
        JsonNode me =
                call("GET", "auth/me").key(key.getSecret()).token(token).expect(200).path("data");
        assertThat(me.path("email").asText()).isEqualTo("test@example.com");
        assertThat(me.has("password")).isFalse();
        call("GET", "auth/me").key(key.getSecret()).expect(401);
        call("GET", "auth/me").key(key.getSecret()).token("nope").expect(401);
        call("GET", "auth/me").key(newKey().getSecret()).token(token).expect(401);
    }

    @Test
    void profileUpdatesAllowedFieldsOnly() throws Exception {
        String token = login().path("accessToken").asText();
        for (String method : new String[] {"PUT", "PATCH"}) {
            assertThat(
                            call(method, "auth/profile")
                                    .key(key.getSecret())
                                    .token(token)
                                    .body(Map.of("firstName", "Test" + method))
                                    .expect(200)
                                    .path("data")
                                    .path("firstName")
                                    .asText())
                    .isEqualTo("Test" + method);
            call(method, "auth/profile")
                    .key(key.getSecret())
                    .token(token)
                    .body(Map.of("roleId", 1))
                    .expect(400);
            call(method, "auth/profile")
                    .key(key.getSecret())
                    .body(Map.of("firstName", "x"))
                    .expect(401);
        }
    }

    @Test
    void ordinaryUsersCannotReadAdminResources() throws Exception {
        String token = login().path("accessToken").asText();
        call("GET", "users").key(key.getSecret()).token(token).expect(403);
    }

    @Test
    void refreshRotatesTheRefreshToken() throws Exception {
        String refresh = login().path("refreshToken").asText();
        JsonNode next =
                call("POST", "auth/refresh")
                        .key(key.getSecret())
                        .body(Map.of("refreshToken", refresh))
                        .expect(200)
                        .path("data");
        assertThat(next.path("accessToken").asText()).isNotBlank();
        call("POST", "auth/refresh")
                .key(key.getSecret())
                .body(Map.of("refreshToken", refresh))
                .expect(401);
        call("POST", "auth/refresh")
                .key(key.getSecret())
                .body(Map.of("refreshToken", ""))
                .expect(401);
    }

    @Test
    void logoutEndsTheSession() throws Exception {
        String token = login().path("accessToken").asText();
        call("POST", "auth/logout").key(key.getSecret()).token(token).expect(200);
        call("GET", "auth/me").key(key.getSecret()).token(token).expect(401);
        call("POST", "auth/logout").key(key.getSecret()).expect(401);
    }

    @Test
    void changePasswordChecksTheCurrentPassword() throws Exception {
        String token = login().path("accessToken").asText();
        String changed = "another-secret-2";
        call("POST", "auth/change-password")
                .key(key.getSecret())
                .token(token)
                .body(Map.of("currentPassword", "wrong-password", "newPassword", changed))
                .expect(401);
        call("POST", "auth/change-password")
                .key(key.getSecret())
                .token(token)
                .body(Map.of("currentPassword", PASSWORD, "newPassword", "short"))
                .expect(400);
        call("POST", "auth/change-password")
                .key(key.getSecret())
                .token(token)
                .body(Map.of("currentPassword", PASSWORD, "newPassword", changed))
                .expect(200);
        call("POST", "auth/login").key(key.getSecret()).body(creds).expect(401);
    }

    @Test
    void forgotAndResetPasswordRestoreAccess() throws Exception {
        call("POST", "auth/forgot-password")
                .key(key.getSecret())
                .body(Map.of("email", "ghost@example.com"))
                .expect(404);
        call("POST", "auth/forgot-password")
                .key(key.getSecret())
                .token(login().path("accessToken").asText())
                .body(Map.of("email", "test@example.com"))
                .expect(403);
        String reset =
                call("POST", "auth/forgot-password")
                        .key(key.getSecret())
                        .body(Map.of("email", "test@example.com"))
                        .expect(200)
                        .path("data")
                        .path("resetToken")
                        .asText();
        call("POST", "auth/reset-password")
                .key(key.getSecret())
                .body(Map.of("resetToken", "bad", "newPassword", PASSWORD))
                .expect(401);
        call("POST", "auth/reset-password")
                .key(key.getSecret())
                .body(Map.of("resetToken", reset, "newPassword", "short"))
                .expect(400);
        String fresh = "brand-new-pass-3";
        call("POST", "auth/reset-password")
                .key(key.getSecret())
                .body(Map.of("resetToken", reset, "newPassword", fresh))
                .expect(200);
        call("POST", "auth/login")
                .key(key.getSecret())
                .body(Map.of("username", "tester", "password", fresh))
                .expect(200);
        call("POST", "auth/reset-password")
                .key(key.getSecret())
                .body(Map.of("resetToken", reset, "newPassword", fresh))
                .expect(401);
    }
}

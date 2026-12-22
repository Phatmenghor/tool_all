package com.movie.features.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.exception.ApiException;
import com.movie.features.auth.controller.AuthController;
import com.movie.features.auth.controller.UserController;
import com.movie.features.auth.dto.response.IssuedSession;
import com.movie.features.auth.dto.response.LoginResponse;
import com.movie.features.auth.service.AdministrationService;
import com.movie.features.auth.service.AuthService;
import com.movie.security.RedisRequestLimits;
import com.movie.shared.component.AuthRequestPolicy;
import com.movie.shared.component.RefreshCookie;
import com.movie.shared.constant.AuthHttp;
import com.movie.support.Fake;
import com.movie.support.Mvc;
import com.movie.support.Props;
import com.movie.support.TestData;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/** Login, refresh, logout and the signed-in user's own profile endpoints. */
class AuthEndpointsTest {
    private static final String TOKEN = "A".repeat(43);
    private static final String LOGIN = "/api/v1/auth/login";
    private static final String BODY = "{\"email\":\"admin@movie.local\",\"password\":\"secret1\"}";

    private final AtomicBoolean allowed = new AtomicBoolean(true);
    private final AtomicReference<Optional<IssuedSession>> loginResult =
            new AtomicReference<>(Optional.empty());
    private final AtomicReference<Optional<IssuedSession>> refreshResult =
            new AtomicReference<>(Optional.empty());
    private Fake<AuthService> auth;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        Mvc.signIn();
        auth =
                Fake.of(AuthService.class)
                        .on("login", args -> loginResult.get())
                        .on("refresh", args -> refreshResult.get())
                        .on("logout", args -> null);
        var limiter =
                new RedisRequestLimits(
                        null, Props.security(), Props.rateLimits()) {
                    @Override
                    public void checkLoginAccount(String email) {
                        if (!allowed.get()) throw ApiException.rateLimited(15);
                    }
                };
        var policy = new AuthRequestPolicy(Props.security(), limiter);
        var profile =
                Fake.of(AdministrationService.class)
                        .returns("profile", TestData.user())
                        .returns("updateProfile", TestData.user())
                        .returns("changePassword", TestData.user())
                        .build();
        mvc =
                Mvc.of(
                        new AuthController(auth.build(), policy, new RefreshCookie(policy)),
                        new UserController(profile));
    }

    @AfterEach
    void tearDown() {
        Mvc.signOut();
    }

    private static IssuedSession session() {
        return new IssuedSession(
                new LoginResponse("access-token", "Bearer", 300, TestData.user()), TOKEN, 600);
    }

    private static MockHttpServletRequestBuilder marked(MockHttpServletRequestBuilder request) {
        return request.header(AuthHttp.REQUEST_MARKER, AuthHttp.REQUEST_MARKER_VALUE);
    }

    @Test
    void loginIssuesATokenAndAnHttpOnlyRefreshCookie() throws Exception {
        loginResult.set(Optional.of(session()));

        var response = mvc.perform(marked(Mvc.json(post(LOGIN), BODY))).andReturn().getResponse();

        var body = Mvc.body(response);
        assertEquals(200, response.getStatus());
        assertEquals("access-token", body.path("data").path("accessToken").asText());
        assertEquals("no-store", response.getHeader(HttpHeaders.CACHE_CONTROL));
        var cookie = response.getHeader(HttpHeaders.SET_COOKIE);
        assertTrue(cookie.contains(AuthHttp.REFRESH_COOKIE + "=" + TOKEN));
        assertTrue(cookie.contains("HttpOnly"));
        assertTrue(cookie.contains("SameSite=Strict"));
        assertTrue(cookie.contains("Max-Age=600"));
    }

    @Test
    void loginPassesAPreviousRefreshCookieForRevocation() throws Exception {
        loginResult.set(Optional.of(session()));

        mvc.perform(
                marked(Mvc.json(post(LOGIN), BODY))
                        .cookie(new Cookie(AuthHttp.REFRESH_COOKIE, TOKEN)));

        assertEquals(Optional.of(TOKEN), auth.argsOf(0)[1]);
    }

    @Test
    void loginWithWrongCredentialsIsUnauthorized() throws Exception {
        var response = mvc.perform(marked(Mvc.json(post(LOGIN), BODY))).andReturn().getResponse();

        var body = Mvc.body(response);
        assertEquals(401, response.getStatus());
        assertEquals("INVALID_CREDENTIALS", body.path("data").path("errorCode").asText());
        assertEquals("Invalid credentials", body.path("message").asText());
    }

    @Test
    void loginWithoutTheRequestMarkerIsForbidden() throws Exception {
        var response = mvc.perform(Mvc.json(post(LOGIN), BODY)).andReturn().getResponse();

        assertEquals(403, response.getStatus());
        assertEquals("ACCESS_DENIED", Mvc.body(response).path("data").path("errorCode").asText());
        assertEquals(0, auth.calls().size());
    }

    @Test
    void loginIsRateLimited() throws Exception {
        allowed.set(false);

        var response = mvc.perform(marked(Mvc.json(post(LOGIN), BODY))).andReturn().getResponse();

        assertEquals(429, response.getStatus());
        assertEquals("15", response.getHeader(HttpHeaders.RETRY_AFTER));
        assertEquals("RATE_LIMITED", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void loginRejectsAnOversizedEmail() throws Exception {
        var body = "{\"email\":\"" + "a".repeat(260) + "\",\"password\":\"secret1\"}";

        var response = mvc.perform(marked(Mvc.json(post(LOGIN), body))).andReturn().getResponse();

        assertEquals(400, response.getStatus());
        assertTrue(Mvc.body(response).path("data").path("fields").has("email"));
    }

    @Test
    void refreshRotatesTheCookie() throws Exception {
        refreshResult.set(Optional.of(session()));

        var response =
                mvc.perform(
                                marked(post("/api/v1/auth/refresh"))
                                        .cookie(new Cookie(AuthHttp.REFRESH_COOKIE, TOKEN)))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Session refreshed", Mvc.body(response).path("message").asText());
        assertTrue(response.getHeader(HttpHeaders.SET_COOKIE).contains(TOKEN));
    }

    @Test
    void refreshWithoutACookieExpiresTheSession() throws Exception {
        var response = mvc.perform(marked(post("/api/v1/auth/refresh"))).andReturn().getResponse();

        assertEquals(401, response.getStatus());
        assertEquals("SESSION_EXPIRED", Mvc.body(response).path("data").path("errorCode").asText());
        assertTrue(response.getHeader(HttpHeaders.SET_COOKIE).contains("Max-Age=0"));
    }

    @Test
    void refreshWithARevokedTokenClearsTheCookie() throws Exception {
        var response =
                mvc.perform(
                                marked(post("/api/v1/auth/refresh"))
                                        .cookie(new Cookie(AuthHttp.REFRESH_COOKIE, TOKEN)))
                        .andReturn()
                        .getResponse();

        assertEquals(401, response.getStatus());
        assertTrue(
                response.getHeader(HttpHeaders.SET_COOKIE)
                        .contains(AuthHttp.REFRESH_COOKIE + "=;"));
    }

    @Test
    void refreshWithoutTheRequestMarkerIsForbidden() throws Exception {
        var response = mvc.perform(post("/api/v1/auth/refresh")).andReturn().getResponse();

        assertEquals(403, response.getStatus());
    }

    @Test
    void logoutRevokesTheSessionAndClearsTheCookie() throws Exception {
        var response =
                mvc.perform(
                                marked(post("/api/v1/auth/logout"))
                                        .cookie(new Cookie(AuthHttp.REFRESH_COOKIE, TOKEN)))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Signed out", Mvc.body(response).path("message").asText());
        assertTrue(response.getHeader(HttpHeaders.SET_COOKIE).contains("Max-Age=0"));
        assertEquals(Optional.of(TOKEN), auth.argsOf(0)[0]);
        assertTrue(((Optional<?>) auth.argsOf(0)[1]).isPresent());
    }

    @Test
    void logoutWithoutTheRequestMarkerIsForbidden() throws Exception {
        var response = mvc.perform(post("/api/v1/auth/logout")).andReturn().getResponse();

        assertEquals(403, response.getStatus());
        assertFalse(auth.calls().contains("logout"));
    }

    @Test
    void khmerLoginFailureUsesRequestLanguage() throws Exception {
        var response =
                mvc.perform(
                                marked(Mvc.json(post(LOGIN), BODY))
                                        .header(HttpHeaders.ACCEPT_LANGUAGE, "km"))
                        .andReturn()
                        .getResponse();

        assertEquals(
                "អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ", Mvc.body(response).path("message").asText());
    }

    // ----- profile -----

    @Test
    void profileReturnsTheSignedInUser() throws Exception {
        var response = mvc.perform(get("/api/v1/users/profile")).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("admin@movie.local", Mvc.body(response).path("data").path("email").asText());
    }

    @Test
    void updateProfile() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        put("/api/v1/users/profile"),
                                        "{\"displayName\":\"New name\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Profile updated successfully", Mvc.body(response).path("message").asText());
    }

    @Test
    void updateProfileRejectsAFutureBirthDate() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        put("/api/v1/users/profile"),
                                        "{\"birthDate\":\"2999-01-01\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertTrue(Mvc.body(response).path("data").path("fields").has("birthDate"));
    }

    @Test
    void changePassword() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        post("/api/v1/users/change-password"),
                                        "{\"currentPassword\":\"secret1\",\"newPassword\":\"secret2\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
    }

    @Test
    void changePasswordRequiresBothPasswords() throws Exception {
        var response =
                mvc.perform(
                                Mvc.json(
                                        post("/api/v1/users/change-password"),
                                        "{\"newPassword\":\"\"}"))
                        .andReturn()
                        .getResponse();

        var fields = Mvc.body(response).path("data").path("fields");
        assertEquals(400, response.getStatus());
        assertTrue(fields.has("currentPassword"));
        assertTrue(fields.has("newPassword"));
    }
}

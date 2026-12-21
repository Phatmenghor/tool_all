package com.movie.features.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.features.auth.controller.AdminRoleController;
import com.movie.features.auth.controller.AdminUserController;
import com.movie.features.auth.dto.response.PasswordResetResponse;
import com.movie.features.auth.service.AdministrationService;
import com.movie.shared.dto.PaginationResponse;
import com.movie.support.Fake;
import com.movie.support.Mvc;
import com.movie.support.TestData;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/** Every admin user and role endpoint: success, validation failure and service errors. */
class AdminControllersTest {
    private static final String USERS = "/api/v1/admin/users";
    private static final String ROLES = "/api/v1/admin/roles";

    private Fake<AdministrationService> fake;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        Mvc.signIn();
        fake =
                Fake.of(AdministrationService.class)
                        .returns("getUser", TestData.user())
                        .returns("createUser", TestData.user())
                        .returns("updateUser", TestData.user())
                        .returns("deleteUser", TestData.user())
                        .returns("revokeSessions", TestData.user())
                        .returns("resetPassword", new PasswordResetResponse("temp-secret"))
                        .returns("roles", List.of(TestData.role()))
                        .returns("getRole", TestData.role())
                        .returns("createRole", TestData.role())
                        .returns("updateRole", TestData.role())
                        .returns("deleteRole", TestData.role())
                        .returns("searchUsers", page(TestData.user()))
                        .returns("searchRoles", page(TestData.role()));
        var service = fake.build();
        mvc = Mvc.of(new AdminUserController(service), new AdminRoleController(service));
    }

    @AfterEach
    void tearDown() {
        Mvc.signOut();
    }

    private static <T> PaginationResponse<T> page(T item) {
        return PaginationResponse.<T>builder()
                .content(List.of(item))
                .pageNo(1)
                .pageSize(15)
                .totalElements(1)
                .totalPages(1)
                .first(true)
                .last(true)
                .build();
    }

    // ----- users -----

    @Test
    void searchUsersReturnsAPage() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(USERS + "/all"), "{\"search\":\"a\"}"))
                        .andReturn()
                        .getResponse();

        var body = Mvc.body(response);
        assertEquals(200, response.getStatus());
        assertTrue(body.path("success").asBoolean());
        assertEquals(1, body.path("data").path("totalElements").asInt());
        assertEquals(
                "admin@movie.local",
                body.path("data").path("content").path(0).path("email").asText());
    }

    @Test
    void searchUsersRejectsAnInvalidPageSize() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(USERS + "/all"), "{\"pageSize\":0}"))
                        .andReturn()
                        .getResponse();

        var body = Mvc.body(response);
        assertEquals(400, response.getStatus());
        assertEquals("VALIDATION_FAILED", body.path("data").path("errorCode").asText());
        assertEquals(
                "Page size must be at least 1",
                body.path("data").path("fields").path("pageSize").asText());
        assertEquals(0, fake.calls().size());
    }

    @Test
    void getUserReturnsTheUser() throws Exception {
        var response = mvc.perform(get(USERS + "/" + TestData.ID)).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Admin", Mvc.body(response).path("data").path("displayName").asText());
    }

    @Test
    void getUserMapsNotFound() throws Exception {
        var service =
                Fake.of(AdministrationService.class)
                        .on(
                                "getUser",
                                args -> {
                                    throw new ResponseStatusException(
                                            HttpStatus.NOT_FOUND, "User not found");
                                })
                        .build();
        var response =
                Mvc.of(new AdminUserController(service))
                        .perform(get(USERS + "/" + TestData.ID))
                        .andReturn()
                        .getResponse();

        var body = Mvc.body(response);
        assertEquals(404, response.getStatus());
        assertEquals(false, body.path("success").asBoolean());
        assertEquals("NOT_FOUND", body.path("data").path("errorCode").asText());
        assertEquals("User not found", body.path("message").asText());
    }

    @Test
    void getUserRejectsAMalformedId() throws Exception {
        var response = mvc.perform(get(USERS + "/not-a-uuid")).andReturn().getResponse();

        assertEquals(400, response.getStatus());
    }

    @Test
    void createUserReturnsCreated() throws Exception {
        var body =
                """
                {"email":"new@movie.local","displayName":"New","password":"secret1","role":"EDITOR"}
                """;
        var response = mvc.perform(Mvc.json(post(USERS), body)).andReturn().getResponse();

        assertEquals(201, response.getStatus());
        assertEquals("User created successfully", Mvc.body(response).path("message").asText());
        assertEquals(Mvc.ADMIN, fake.argsOf(0)[1]);
    }

    @Test
    void createUserValidatesTheBody() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(USERS), "{\"email\":\"bad\",\"password\":\"x\"}"))
                        .andReturn()
                        .getResponse();

        var fields = Mvc.body(response).path("data").path("fields");
        assertEquals(400, response.getStatus());
        assertTrue(fields.has("email"));
        assertTrue(fields.has("displayName"));
        assertTrue(fields.has("role"));
    }

    @Test
    void createUserMapsABusinessFailure() throws Exception {
        var service =
                Fake.of(AdministrationService.class)
                        .on(
                                "createUser",
                                args -> {
                                    throw new ResponseStatusException(
                                            HttpStatus.BAD_REQUEST, "Unknown role");
                                })
                        .build();
        var body =
                "{\"email\":\"a@b.co\",\"displayName\":\"A\",\"password\":\"secret1\",\"role\":\"X\"}";
        var response =
                Mvc.of(new AdminUserController(service))
                        .perform(Mvc.json(post(USERS), body))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertEquals("Unknown role", Mvc.body(response).path("message").asText());
    }

    @Test
    void updateUserAcceptsAStatus() throws Exception {
        var response =
                mvc.perform(Mvc.json(put(USERS + "/" + TestData.ID), "{\"status\":\"INACTIVE\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals(1, fake.count("updateUser"));
    }

    @Test
    void updateUserRejectsAnUnknownStatus() throws Exception {
        var response =
                mvc.perform(Mvc.json(put(USERS + "/" + TestData.ID), "{\"status\":\"BANNED\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertTrue(Mvc.body(response).path("data").path("fields").has("status"));
    }

    @Test
    void deleteUserPassesTheActor() throws Exception {
        var response = mvc.perform(delete(USERS + "/" + TestData.ID)).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals(Mvc.ADMIN, fake.argsOf(0)[1]);
    }

    @Test
    void resetPasswordIsNeverCached() throws Exception {
        var response =
                mvc.perform(post(USERS + "/" + TestData.ID + "/reset-password"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertEquals(
                "temp-secret", Mvc.body(response).path("data").path("defaultPassword").asText());
    }

    @Test
    void revokeSessionsReturnsTheUser() throws Exception {
        var response =
                mvc.perform(post(USERS + "/" + TestData.ID + "/revoke-sessions"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Sessions revoked", Mvc.body(response).path("message").asText());
    }

    // ----- roles -----

    @Test
    void listRoles() throws Exception {
        var response = mvc.perform(get(ROLES)).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("EDITOR", Mvc.body(response).path("data").path(0).path("code").asText());
    }

    @Test
    void getRole() throws Exception {
        var response = mvc.perform(get(ROLES + "/" + TestData.ID)).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Editor", Mvc.body(response).path("data").path("name").asText());
    }

    @Test
    void searchRolesReturnsAPage() throws Exception {
        var response = mvc.perform(Mvc.json(post(ROLES + "/all"), "{}")).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals(1, Mvc.body(response).path("data").path("content").size());
    }

    @Test
    void searchRolesRejectsABadSortDirection() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(ROLES + "/all"), "{\"sortDirection\":\"UP\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertTrue(Mvc.body(response).path("data").path("fields").has("sortDirection"));
    }

    @Test
    void createRoleReturnsCreated() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(ROLES), "{\"code\":\"EDITOR\",\"name\":\"Editor\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(201, response.getStatus());
    }

    @Test
    void createRoleRequiresAName() throws Exception {
        var response =
                mvc.perform(Mvc.json(post(ROLES), "{\"code\":\"EDITOR\",\"name\":\" \"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertTrue(Mvc.body(response).path("data").path("fields").has("name"));
    }

    @Test
    void updateRole() throws Exception {
        var response =
                mvc.perform(Mvc.json(put(ROLES + "/" + TestData.ID), "{\"name\":\"Editors\"}"))
                        .andReturn()
                        .getResponse();

        assertEquals(200, response.getStatus());
    }

    @Test
    void deleteRoleMapsAConflictingRule() throws Exception {
        var service =
                Fake.of(AdministrationService.class)
                        .on(
                                "deleteRole",
                                args -> {
                                    throw new ResponseStatusException(
                                            HttpStatus.BAD_REQUEST,
                                            "This role still has assigned users");
                                })
                        .build();
        var response =
                Mvc.of(new AdminRoleController(service))
                        .perform(delete(ROLES + "/" + TestData.ID))
                        .andReturn()
                        .getResponse();

        assertEquals(400, response.getStatus());
        assertEquals(
                "This role still has assigned users", Mvc.body(response).path("message").asText());
    }

    @Test
    void deleteRole() throws Exception {
        var response = mvc.perform(delete(ROLES + "/" + TestData.ID)).andReturn().getResponse();

        assertEquals(200, response.getStatus());
        assertEquals("Role deleted successfully", Mvc.body(response).path("message").asText());
    }
}

package com.movie.features.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.exception.ApiException;
import com.movie.features.auth.component.AccountGuard;
import com.movie.features.auth.component.ProfileJson;
import com.movie.features.auth.dto.filter.RoleFilterRequest;
import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.dto.request.PasswordChange;
import com.movie.features.auth.dto.request.ProfileUpdate;
import com.movie.features.auth.dto.request.RoleRequest;
import com.movie.features.auth.dto.request.UserCreate;
import com.movie.features.auth.dto.request.UserUpdate;
import com.movie.features.auth.mapper.RoleMapper;
import com.movie.features.auth.mapper.UserMapper;
import com.movie.features.auth.mapper.UserResponseAssembler;
import com.movie.features.auth.models.Role;
import com.movie.features.auth.models.User;
import com.movie.features.auth.repository.RoleRepository;
import com.movie.features.auth.repository.UserRepository;
import com.movie.features.auth.service.AdministrationService;
import com.movie.features.auth.service.AuthService;
import com.movie.features.auth.service.RoleAdministrationService;
import com.movie.features.auth.service.impl.AdministrationServiceImpl;
import com.movie.features.auth.service.impl.RoleAdministrationServiceImpl;
import com.movie.features.middleware.media.service.MediaReferences;
import com.movie.security.Security;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.support.Accounts;
import com.movie.support.Fake;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mapstruct.factory.Mappers;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** User and role administration rules, with in-memory accounts and roles. */
class AdministrationServiceTest {
    private static final String IMAGE = "/media/movie/2026-12/22222222-2222-2222-2222-222222222222";

    private final Accounts accounts = new Accounts();
    private final List<Role> roles = new ArrayList<>();
    private final List<String> replacedImages = new ArrayList<>();
    private final List<String> sessionEvents = new ArrayList<>();
    private AdministrationService service;
    private RoleAdministrationService roleService;
    private long adminId;
    private long editorId;
    private Security.Principal admin;
    private Security.Principal editor;

    private static Role role(String code) {
        var role = new Role();
        role.setId(UUID.randomUUID());
        role.setCode(code);
        role.setName(code);
        return role;
    }

    @BeforeEach
    void setUp() {
        adminId = accounts.add("admin@movie.local", "secret1", "ADMIN", true);
        editorId = accounts.add("editor@movie.local", "secret1", "EDITOR", true);
        admin = new Security.Principal(adminId, UUID.randomUUID());
        editor = new Security.Principal(editorId, UUID.randomUUID());
        roles.addAll(List.of(role("ADMIN"), role("EDITOR"), role("VIEWER")));

        var roleRepository =
                Fake.of(RoleRepository.class)
                        .on(
                                "findAll",
                                args ->
                                        args[1] instanceof Pageable p
                                                ? new PageImpl<>(
                                                        List.copyOf(roles), p, roles.size())
                                                : List.copyOf(roles))
                        .on(
                                "findByIdAndIsDeletedFalse",
                                args ->
                                        roles.stream()
                                                .filter(
                                                        r ->
                                                                r.getId().equals(args[0])
                                                                        && !r.getIsDeleted())
                                                .findFirst())
                        .on(
                                "existsByCodeAndIsDeletedFalse",
                                args ->
                                        roles.stream()
                                                .anyMatch(
                                                        r ->
                                                                r.getCode().equals(args[0])
                                                                        && !r.getIsDeleted()))
                        .on("lockAdminRole", args -> Optional.of(roles.getFirst()))
                        .on(
                                "saveAndFlush",
                                args -> {
                                    var r = (Role) args[0];
                                    r.setId(UUID.randomUUID());
                                    roles.add(r);
                                    return r;
                                })
                        .on("flush", args -> null)
                        .build();
        var userRepository =
                Fake.of(UserRepository.class)
                        .on(
                                "findAll",
                                args -> {
                                    var users = new ArrayList<User>();
                                    for (var row : accounts.rows.values()) {
                                        var user = new User();
                                        user.setId((UUID) row.get("public_id"));
                                        user.setEmail((String) row.get("email"));
                                        user.setRole((String) row.get("role"));
                                        user.setRoleName((String) row.get("role_name"));
                                        user.setStatus(
                                                EntityStatus.valueOf((String) row.get("status")));
                                        user.setProfile(new ObjectMapper().createObjectNode());
                                        user.setAvatarUrl((String) row.get("avatar_url"));
                                        user.setCoverUrl((String) row.get("cover_url"));
                                        users.add(user);
                                    }
                                    return new PageImpl<>(users, (Pageable) args[1], users.size());
                                })
                        .build();
        var auth =
                Fake.of(AuthService.class)
                        .on(
                                "revokeOther",
                                args -> sessionEvents.add("revokeOther:" + args[0] + ":" + args[1]))
                        .on("randomToken", args -> "temporary-password")
                        .build();
        var media =
                Fake.of(MediaReferences.class)
                        .on(
                                "asset",
                                args ->
                                        args[0] == null || ((String) args[0]).isBlank()
                                                ? null
                                                : args[0])
                        .on(
                                "profileAsset",
                                args -> {
                                    if (IMAGE.equals(args[0]))
                                        throw ApiException.forbidden("Access denied");
                                    return args[0];
                                })
                        .on(
                                "deleteReplacedPath",
                                args ->
                                        args[0] != null
                                                && !args[0].equals(args[1])
                                                && replacedImages.add("replaced"))
                        .build();
        var guard = new AccountGuard(accounts.repository(), roleRepository);
        service =
                new AdministrationServiceImpl(
                        accounts.repository(),
                        Accounts.ENCODER,
                        auth,
                        new UserResponseAssembler(
                                new ObjectMapper(), Mappers.getMapper(UserMapper.class)),
                        userRepository,
                        roleRepository,
                        new PaginationMapper(),
                        guard,
                        new ProfileJson(new ObjectMapper(), media));
        roleService =
                new RoleAdministrationServiceImpl(
                        roleRepository,
                        accounts.repository(),
                        guard,
                        Mappers.getMapper(RoleMapper.class),
                        new PaginationMapper());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private static UserCreate newUser(String email, String password, String role) {
        return new UserCreate(email, "New User", password, role, null, null, null);
    }

    private static void assertStatus(int status, Executable call) {
        assertEquals(
                status, assertThrows(ResponseStatusException.class, call).getStatusCode().value());
    }

    // ----- users -----

    @Test
    void searchUsersMapsEveryAccount() {
        var page = service.searchUsers(new UserFilterRequest());

        assertEquals(2, page.getContent().size());
        assertEquals(2, page.getTotalElements());
        assertEquals(EntityStatus.ACTIVE, page.getContent().getFirst().getStatus());
    }

    @Test
    void getUserFindsByPublicIdOrFails() {
        assertEquals("editor@movie.local", service.getUser(accounts.publicId(editorId)).getEmail());
        assertStatus(404, () -> service.getUser(UUID.randomUUID()));
    }

    @Test
    void createUserNormalisesTheEmailAndHashesThePassword() {
        var created = service.createUser(newUser("New@Movie.Local", "secret1", "VIEWER"), admin);

        assertEquals("new@movie.local", created.getEmail());
        assertEquals("VIEWER", created.getRole());
        var stored = accounts.rows.get(3L);
        assertTrue(Accounts.ENCODER.matches("secret1", (String) stored.get("password_hash")));
    }

    @Test
    void createUserValidatesEmailPasswordRoleAndPhone() {
        assertStatus(400, () -> service.createUser(newUser("nope", "secret1", "VIEWER"), admin));
        assertStatus(400, () -> service.createUser(newUser("a@b.co", "abc", "VIEWER"), admin));
        assertStatus(400, () -> service.createUser(newUser("a@b.co", "secret1", "GHOST"), admin));
        assertStatus(
                400,
                () ->
                        service.createUser(
                                new UserCreate(
                                        "a@b.co", "A", "secret1", "VIEWER", null, "phone!", null),
                                admin));
        assertEquals(2, accounts.rows.size());
    }

    @Test
    void createUserIsForbiddenForANonAdminPrincipal() {
        signIn(editor);

        assertStatus(403, () -> service.createUser(newUser("a@b.co", "secret1", "VIEWER"), editor));
    }

    private static void signIn(Security.Principal principal) {
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(principal, null, List.of()));
    }

    @Test
    void updateUserChangesRoleAndStatusAndRevokesSessions() {
        var updated =
                service.updateUser(
                        accounts.publicId(editorId),
                        new UserUpdate(
                                "Eddie",
                                "VIEWER",
                                EntityStatus.INACTIVE,
                                "bio",
                                "+855 12 345",
                                LocalDate.of(1990, 1, 1)),
                        admin);

        assertEquals("Eddie", updated.getDisplayName());
        assertEquals("VIEWER", updated.getRole());
        assertEquals(EntityStatus.INACTIVE, updated.getStatus());
        assertEquals("bio", updated.getDescription());
        assertEquals(List.of("revokeOther:" + editorId + ":null"), sessionEvents);
    }

    @Test
    void updateUserWithoutRoleOrStatusChangeKeepsSessions() {
        service.updateUser(
                accounts.publicId(editorId),
                new UserUpdate("Eddie", null, null, null, null, null),
                admin);

        assertTrue(sessionEvents.isEmpty());
    }

    @Test
    void updateUserRejectsBadInput() {
        var id = accounts.publicId(editorId);

        assertStatus(
                404,
                () ->
                        service.updateUser(
                                UUID.randomUUID(),
                                new UserUpdate(null, null, null, null, null, null),
                                admin));
        assertStatus(
                400,
                () ->
                        service.updateUser(
                                id, new UserUpdate(" ", null, null, null, null, null), admin));
        assertStatus(
                400,
                () ->
                        service.updateUser(
                                id, new UserUpdate(null, "GHOST", null, null, null, null), admin));
    }

    @Test
    void theLastActiveAdministratorCannotBeDemotedOrDisabled() {
        var id = accounts.publicId(adminId);

        assertStatus(
                400,
                () ->
                        service.updateUser(
                                id, new UserUpdate(null, "EDITOR", null, null, null, null), admin));
        assertStatus(
                400,
                () ->
                        service.updateUser(
                                id,
                                new UserUpdate(null, null, EntityStatus.INACTIVE, null, null, null),
                                admin));
        assertStatus(400, () -> service.deleteUser(id, admin));
    }

    @Test
    void anotherAdminCanBeDemotedWhileOneRemains() {
        long second = accounts.add("second@movie.local", "secret1", "ADMIN", true);

        var updated =
                service.updateUser(
                        accounts.publicId(second),
                        new UserUpdate(null, "EDITOR", null, null, null, null),
                        admin);

        assertEquals("EDITOR", updated.getRole());
    }

    @Test
    void deleteUserRemovesTheAccountItsImagesAndSessions() {
        accounts.rows.get(editorId).put("avatar_url", IMAGE);
        var deleted = service.deleteUser(accounts.publicId(editorId), admin);

        assertEquals("editor@movie.local", deleted.getEmail());
        assertTrue(accounts.events.contains("delete:" + editorId));
        assertEquals(List.of("replaced"), replacedImages);
        assertEquals(List.of("revokeOther:" + editorId + ":null"), sessionEvents);
        assertStatus(404, () -> service.deleteUser(UUID.randomUUID(), admin));
    }

    @Test
    void deleteUserCannotDeleteYourself() {
        long second = accounts.add("second@movie.local", "secret1", "EDITOR", true);

        assertStatus(
                400,
                () ->
                        service.deleteUser(
                                accounts.publicId(second),
                                new Security.Principal(second, UUID.randomUUID())));
    }

    @Test
    void resetPasswordSetsATemporaryPasswordAndRevokesSessions() {
        var reset = service.resetPassword(accounts.publicId(editorId), admin);

        assertEquals("temporary-password", reset.getDefaultPassword());
        assertTrue(
                Accounts.ENCODER.matches(
                        "temporary-password",
                        (String) accounts.rows.get(editorId).get("password_hash")));
        assertEquals(List.of("revokeOther:" + editorId + ":null"), sessionEvents);
    }

    @Test
    void resetPasswordRejectsYourselfAndUnknownUsers() {
        assertStatus(400, () -> service.resetPassword(accounts.publicId(adminId), admin));
        assertStatus(404, () -> service.resetPassword(UUID.randomUUID(), admin));
    }

    // ----- profile -----

    @Test
    void profileReturnsTheCurrentUser() {
        assertEquals("editor@movie.local", service.profile(editor).getEmail());
    }

    @Test
    void updateProfileChangesNameAndDetails() {
        var updated =
                service.updateProfile(
                        new ProfileUpdate(
                                "Eddie",
                                null,
                                null,
                                "About me",
                                "+855 12 345",
                                LocalDate.of(1990, 5, 5)),
                        editor);

        assertEquals("Eddie", updated.getDisplayName());
        assertEquals("About me", updated.getDescription());
        assertEquals("1990-05-05", updated.getBirthDate());
    }

    @Test
    void updateProfileRejectsABlankNameAndABadPhone() {
        assertStatus(
                400,
                () ->
                        service.updateProfile(
                                new ProfileUpdate(" ", null, null, null, null, null), editor));
        assertStatus(
                400,
                () ->
                        service.updateProfile(
                                new ProfileUpdate(null, null, null, null, "x", null), editor));
    }

    @Test
    void staffCanSetImagesAndOtherUsersNeedTheirOwnUploads() {
        var updated =
                service.updateProfile(
                        new ProfileUpdate(null, IMAGE, null, null, null, null), editor);
        assertEquals(IMAGE, updated.getAvatarUrl());

        long viewer = accounts.add("viewer@movie.local", "secret1", "VIEWER", true);
        assertStatus(
                403,
                () ->
                        service.updateProfile(
                                new ProfileUpdate(null, IMAGE, null, null, null, null),
                                new Security.Principal(viewer, UUID.randomUUID())));
        var viewerActor = new Security.Principal(viewer, UUID.randomUUID());
        String ownImage = "/media/movie/2026-12/" + UUID.randomUUID();
        var viewerProfile =
                service.updateProfile(
                        new ProfileUpdate(null, ownImage, ownImage, null, null, null), viewerActor);
        assertEquals(ownImage, viewerProfile.getAvatarUrl());
        assertEquals(ownImage, viewerProfile.getCoverUrl());
        var cleared =
                service.updateProfile(
                        new ProfileUpdate(null, "", null, null, null, null), viewerActor);
        assertNull(cleared.getAvatarUrl());
        assertEquals(ownImage, cleared.getCoverUrl());
    }

    @Test
    void changePasswordChecksTheCurrentPasswordAndKeepsTheCurrentSession() {
        assertStatus(
                400,
                () -> service.changePassword(new PasswordChange("wrong-one", "secret2"), editor));
        assertStatus(
                400,
                () -> service.changePassword(new PasswordChange("secret1", "secret1"), editor));
        assertStatus(
                400, () -> service.changePassword(new PasswordChange("secret1", "abc"), editor));

        service.changePassword(new PasswordChange("secret1", "secret2"), editor);

        assertTrue(
                Accounts.ENCODER.matches(
                        "secret2", (String) accounts.rows.get(editorId).get("password_hash")));
        assertEquals(
                List.of("revokeOther:" + editorId + ":" + editor.getSessionId()), sessionEvents);
    }

    // ----- roles -----

    @Test
    void rolesAreListedAndSearched() {
        assertEquals(3, roleService.roles().size());
        var page = roleService.searchRoles(new RoleFilterRequest());
        assertEquals(3, page.getContent().size());
        assertEquals("ADMIN", page.getContent().getFirst().getCode());
    }

    @Test
    void getRoleOrNotFound() {
        assertEquals("EDITOR", roleService.getRole(roles.get(1).getId()).getCode());
        assertStatus(404, () -> roleService.getRole(UUID.randomUUID()));
    }

    @Test
    void createRoleUpperCasesTheCodeAndValidatesIt() {
        var created =
                roleService.createRole(new RoleRequest("support_team", "Support", "Helps"), admin);

        assertEquals("SUPPORT_TEAM", created.getCode());
        assertEquals(String.valueOf(adminId), created.getCreatedBy());
        for (String bad : new String[] {null, "", "1abc", "a", "has space", "x".repeat(60)}) {
            assertStatus(
                    400, () -> roleService.createRole(new RoleRequest(bad, "Name", null), admin));
        }
    }

    @Test
    void updateRoleChangesNameAndDescription() {
        var updated =
                roleService.updateRole(
                        roles.get(2).getId(), new RoleRequest(null, "Viewers", "Read only"), admin);

        assertEquals("Viewers", updated.getName());
        assertEquals("Read only", updated.getDescription());
        assertEquals("VIEWER", updated.getCode());
        assertStatus(
                404,
                () ->
                        roleService.updateRole(
                                UUID.randomUUID(), new RoleRequest(null, "x", null), admin));
    }

    @Test
    void deleteRoleProtectsBuiltInRolesAndRolesInUse() {
        accounts.add("viewer@movie.local", "secret1", "VIEWER", true);

        assertStatus(400, () -> roleService.deleteRole(roles.get(0).getId(), admin));
        assertStatus(400, () -> roleService.deleteRole(roles.get(1).getId(), admin));
        assertStatus(400, () -> roleService.deleteRole(roles.get(2).getId(), admin));
        assertStatus(404, () -> roleService.deleteRole(UUID.randomUUID(), admin));

        var custom = roleService.createRole(new RoleRequest("TEMP", "Temp", null), admin);
        roleService.deleteRole(custom.getId(), admin);
        assertTrue(roles.getLast().getIsDeleted());
        assertEquals(String.valueOf(adminId), roles.getLast().getDeletedBy());
        assertStatus(404, () -> roleService.getRole(custom.getId()));
    }

    @Test
    void roleChangesRequireAnEnabledAdministrator() {
        accounts.rows.get(adminId).put("status", "INACTIVE");
        signIn(admin);

        assertStatus(
                403, () -> roleService.createRole(new RoleRequest("TEMP", "Temp", null), admin));
    }
}

package com.movie.features.auth.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.auth.component.AccountGuard;
import com.movie.features.auth.component.ProfileJson;
import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.dto.request.PasswordChange;
import com.movie.features.auth.dto.request.ProfileUpdate;
import com.movie.features.auth.dto.request.UserCreate;
import com.movie.features.auth.dto.request.UserUpdate;
import com.movie.features.auth.dto.response.PasswordResetResponse;
import com.movie.features.auth.dto.response.UserResponse;
import com.movie.features.auth.mapper.UserResponseAssembler;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.auth.repository.RoleRepository;
import com.movie.features.auth.repository.UserRepository;
import com.movie.features.auth.service.AdministrationService;
import com.movie.features.auth.service.AuthService;
import com.movie.features.auth.specification.UserSpecification;
import com.movie.security.Security;
import com.movie.shared.constant.AuthConstants;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** User administration: list, create, update, delete, password and session control, profile. */
@Service
@RequiredArgsConstructor
public class AdministrationServiceImpl implements AdministrationService {
    private final AccountRepository accounts;
    private final BCryptPasswordEncoder encoder;
    private final AuthService auth;
    private final UserResponseAssembler userMapper;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PaginationMapper pagination;
    private final AccountGuard guard;
    private final ProfileJson profiles;

    @Override
    public PaginationResponse<UserResponse> searchUsers(UserFilterRequest filter) {
        // Page of users by filter, in creation order.
        var page =
                userRepository.findAll(
                        UserSpecification.filter(filter), PaginationUtils.createPageable(filter));

        return pagination.toPaginationResponse(page.map(userMapper::toResponse));
    }

    @Override
    public UserResponse getUser(UUID id) {
        return userMapper.toResponse(guard.requireUser(guard.resolve(id)));
    }

    @Transactional
    @Override
    public UserResponse createUser(UserCreate body, Security.Principal actor) {
        String email = body.getEmail();
        if (!Security.validEmail(email)) throw ApiException.badRequest("Enter a valid email");
        checkPassword(body.getPassword());

        guard.lockAdministration();
        requireRole(body.getRole());

        long id =
                accounts.createAccount(
                        email.toLowerCase(Locale.ROOT),
                        body.getDisplayName(),
                        encoder.encode(body.getPassword()),
                        body.getRole(),
                        EntityStatus.ACTIVE.name(),
                        profiles.read(
                                        body.getDescription(),
                                        body.getPhoneNumber(),
                                        body.getBirthDate())
                                .toString(),
                        actor.getName());
        return userMapper.toResponse(guard.requireUser(id));
    }

    @Transactional
    @Override
    public UserResponse updateUser(UUID publicId, UserUpdate body, Security.Principal actor) {
        long id = guard.resolve(publicId);
        guard.lockAdministration();
        var user = guard.requireLockedUser(id);

        // Omitted fields keep their current value.
        String role = provided(body.getRole(), (String) user.get("role"));
        EntityStatus status =
                body.getStatus() != null
                        ? body.getStatus()
                        : EntityStatus.valueOf((String) user.get("status"));
        guard.checkAdminChange(actor, id, user, role, status);
        requireRole(role);

        String name = displayName(body.getDisplayName(), user);

        accounts.updateAccount(
                id,
                name,
                role,
                status.name(),
                profiles.read(body.getDescription(), body.getPhoneNumber(), body.getBirthDate())
                        .toString(),
                actor.getName());

        // A changed role or status invalidates every signed-in session of the account.
        boolean roleChanged = !role.equals(user.get("role"));
        boolean statusChanged = !status.name().equals(user.get("status"));
        if (roleChanged || statusChanged) auth.revokeOther(id, null);
        return userMapper.toResponse(guard.requireUser(id));
    }

    @Transactional
    @Override
    public UserResponse deleteUser(UUID publicId, Security.Principal actor) {
        long id = guard.resolve(publicId);
        guard.lockAdministration();
        var user = guard.requireLockedUser(id);

        // Cannot delete yourself or the last active administrator.
        guard.checkAdminChange(actor, id, user, "", EntityStatus.INACTIVE);
        if (actor.getUserId() == id) {
            throw ApiException.badRequest("You cannot delete your own account");
        }

        profiles.releaseImages(user);
        accounts.deleteAccount(id, actor.getName());
        auth.revokeOther(id, null);
        return userMapper.toResponse(user);
    }

    @Transactional
    @Override
    public PasswordResetResponse resetPassword(UUID publicId, Security.Principal actor) {
        long id = guard.resolve(publicId);
        guard.requireLockedUser(id);
        if (actor.getUserId() == id) {
            throw ApiException.badRequest("Use the profile page to change your own password");
        }

        String temporary = auth.randomToken();
        accounts.changePassword(id, encoder.encode(temporary), actor.getName());
        auth.revokeOther(id, null);
        return new PasswordResetResponse(temporary);
    }

    @Transactional
    @Override
    public UserResponse revokeSessions(UUID publicId, Security.Principal actor) {
        long id = guard.resolve(publicId);
        var user = guard.requireLockedUser(id);
        auth.revokeOther(id, null);
        return userMapper.toResponse(user);
    }

    @Override
    public UserResponse profile(Security.Principal actor) {
        return userMapper.toResponse(guard.requireUser(actor.getUserId()));
    }

    @Transactional
    @Override
    public UserResponse updateProfile(ProfileUpdate body, Security.Principal actor) {
        var account = guard.requireLockedUser(actor.getUserId());
        String name = displayName(body.getDisplayName(), account);

        var changes =
                profiles.read(body.getDescription(), body.getPhoneNumber(), body.getBirthDate());
        profiles.applyImages(body, account, changes);
        accounts.updateProfile(actor.getUserId(), name, changes.toString(), actor.getName());
        return profile(actor);
    }

    @Transactional
    @Override
    public UserResponse changePassword(PasswordChange body, Security.Principal actor) {
        var user = guard.requireLockedUser(actor.getUserId());
        checkPassword(body.getNewPassword());

        if (!Security.validPassword(body.getCurrentPassword())
                || !encoder.matches(
                        body.getCurrentPassword(), (String) user.get("password_hash"))) {
            throw ApiException.badRequest("Current password is incorrect");
        }
        if (body.getCurrentPassword().equals(body.getNewPassword())) {
            throw ApiException.badRequest("Choose a different password");
        }

        accounts.changePassword(
                actor.getUserId(), encoder.encode(body.getNewPassword()), actor.getName());
        auth.revokeOther(actor.getUserId(), actor.getSessionId());
        return userMapper.toResponse(guard.requireUser(actor.getUserId()));
    }

    private void requireRole(String code) {
        if (code == null || !roleRepository.existsByCodeAndIsDeletedFalse(code)) {
            throw ApiException.badRequest("Unknown role");
        }
    }

    private static String displayName(String requested, Map<String, Object> account) {
        var name = provided(requested, (String) account.get("display_name"));
        if (name != null && name.isBlank()) throw ApiException.badRequest("Name is required");
        return name;
    }

    private static String provided(String value, String fallback) {
        return value == null ? fallback : value;
    }

    private static void checkPassword(String password) {
        if (!Security.validPassword(password)) {
            throw ApiException.badRequest(
                    "Password must be at least %d characters and at most %d UTF-8 bytes"
                            .formatted(
                                    AuthConstants.MIN_PASSWORD_CODE_POINTS,
                                    AuthConstants.MAX_PASSWORD_BYTES));
        }
    }
}

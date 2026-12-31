package com.shadowtools.features.identity.auth.service.impl;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.identity.auth.dto.request.PasswordChangeRequest;
import com.shadowtools.features.identity.auth.dto.request.ProfileUpdateRequest;
import com.shadowtools.features.identity.auth.dto.response.ResetPasswordResponse;
import com.shadowtools.features.identity.auth.dto.request.UserCreateRequest;
import com.shadowtools.features.identity.auth.dto.filter.UserFilterRequest;
import com.shadowtools.features.identity.auth.dto.response.UserResponse;
import com.shadowtools.features.identity.auth.dto.request.UserUpdateRequest;
import com.shadowtools.features.identity.auth.mapper.UserMapper;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.identity.auth.repository.AuthSessionRepository;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import com.shadowtools.features.identity.auth.component.RoleRegistry;
import com.shadowtools.features.identity.auth.service.UserService;
import com.shadowtools.features.identity.auth.specification.UserSpecification;
import com.shadowtools.features.platform.middleware.files.service.MediaService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import com.shadowtools.shared.component.SecretGenerator;
import com.shadowtools.shared.constants.AuthConstants;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Implements administrator account management and self-service profile operations. */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PaginationMapper paginationMapper;
    private final PasswordEncoder passwordEncoder;
    private final SecurityUtils securityUtils;
    private final MediaService mediaService;
    private final RoleRegistry roleRegistry;
    private final AuthSessionRepository sessions;
    private final SecretGenerator secretGenerator;

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter) {
        Pageable pageable = PaginationUtils.createPageable(filter);
        Page<User> page = userRepository.findAll(UserSpecification.filter(filter), pageable);
        return userMapper.toPaginationResponse(page, paginationMapper);
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserById(UUID id) {
        return userMapper.toResponse(find(id));
    }

    @Override
    public UserResponse createUser(UserCreateRequest request) {
        if (userRepository.existsByEmailIgnoreCase(User.normalizeEmail(request.getEmail()))) {
            throw BusinessException.conflict("Email is already registered", "EMAIL_TAKEN");
        }
        User user = userMapper.toEntity(request);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(roleRegistry.require(request.getRole()));
        User saved = userRepository.save(user);
        return userMapper.toResponse(saved);
    }

    @Override
    public UserResponse updateUser(UUID id, UserUpdateRequest request) {
        User user = find(id);
        User actor = securityUtils.getCurrentUser();
        if (actor.getId().equals(id)
                && ((request.getRole() != null
                                && !request.getRole().equalsIgnoreCase(user.getRole()))
                        || (request.getStatus() != null && request.getStatus() != Status.ACTIVE))) {
            throw BusinessException.badRequest(
                    "You cannot change your own role or deactivate yourself");
        }
        if (request.getRole() != null) request.setRole(roleRegistry.require(request.getRole()));
        String oldAvatar = user.getAvatarUrl();
        String oldCover = user.getCoverUrl();
        userMapper.updateEntity(request, user);
        User saved = userRepository.save(user);
        mediaService.deleteReplaced(oldAvatar, saved.getAvatarUrl());
        mediaService.deleteReplaced(oldCover, saved.getCoverUrl());
        return userMapper.toResponse(saved);
    }

    @Override
    public ResetPasswordResponse resetPassword(UUID id) {
        User user = findForUpdate(id);
        if (securityUtils.currentUserId().equals(id)) {
            throw BusinessException.badRequest(
                    "Use Change password in your profile to change your own password");
        }
        String temporaryPassword = secretGenerator.randomUrlSafeSecret(
                AuthConstants.PLACEHOLDER_PASSWORD_BYTES);
        replacePassword(user, temporaryPassword);
        return new ResetPasswordResponse(temporaryPassword);
    }

    @Override
    public UserResponse deleteUser(UUID id) {
        User user = find(id);
        if (securityUtils.currentUserId().equals(id)) {
            throw BusinessException.badRequest("You cannot delete your own account");
        }
        user.softDelete();
        userRepository.save(user);
        return userMapper.toResponse(user);
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getProfile() {
        return userMapper.toResponse(find(securityUtils.currentUserId()));
    }

    @Override
    public UserResponse updateProfile(ProfileUpdateRequest request) {
        User user = find(securityUtils.currentUserId());
        String oldAvatar = user.getAvatarUrl();
        String oldCover = user.getCoverUrl();
        userMapper.updateProfile(request, user);
        User saved = userRepository.save(user);
        mediaService.deleteReplaced(oldAvatar, saved.getAvatarUrl());
        mediaService.deleteReplaced(oldCover, saved.getCoverUrl());
        return userMapper.toResponse(saved);
    }

    @Override
    public void changePassword(PasswordChangeRequest request) {
        User user = findForUpdate(securityUtils.currentUserId());
        if (user.getStatus() != Status.ACTIVE
                || !sessions.isActive(user.getId(), securityUtils.currentSessionId())) {
            throw BusinessException.unauthorized("User not authenticated");
        }
        if (user.isHasPassword()) {
            if (request.getCurrentPassword() == null
                    || request.getCurrentPassword().isBlank()
                    || !passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
                throw BusinessException.badRequest(
                        "Current password is incorrect", "INVALID_PASSWORD", null);
            }
        }
        // a Google-only account may set its first password without a current one; afterwards both
        // sign-in methods work
        replacePassword(user, request.getNewPassword());
    }

    private void replacePassword(User user, String password) {
        user.setPassword(passwordEncoder.encode(password));
        user.setHasPassword(true);
        user.refreshAuthProvider();
        userRepository.save(user);
        sessions.revokeAll(user.getId());
    }

    private User findForUpdate(UUID id) {
        return userRepository.findForUpdate(id)
                .orElseThrow(() -> BusinessException.notFound("User not found"));
    }

    private User find(UUID id) {
        return userRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("User not found"));
    }
}

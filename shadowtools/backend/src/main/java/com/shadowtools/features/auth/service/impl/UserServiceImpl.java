package com.shadowtools.features.auth.service.impl;

import static com.shadowtools.shared.utils.OptionalText.blankToNull;

import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.auth.dto.UserDtos.PasswordChangeRequest;
import com.shadowtools.features.auth.dto.UserDtos.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.UserDtos.ResetPasswordResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserCreateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserFilterRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserUpdateRequest;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.UserService;
import com.shadowtools.features.auth.specification.UserSpecification;
import com.shadowtools.features.media.component.MediaUrls;
import com.shadowtools.features.media.service.MediaService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
    private final AuditLogService auditLogService;
    private final MediaService mediaService;
    private final MediaUrls mediaUrls;
    private final com.shadowtools.features.auth.service.RoleCatalog roleCatalog;

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter) {
        Pageable pageable =
                PaginationUtils.createPageable(
                        filter.getPageNo(),
                        filter.getPageSize(),
                        filter.getSortBy(),
                        filter.getSortDirection(),
                        java.util.Set.of("createdAt", "updatedAt", "lastLoginAt"),
                        "createdAt",
                        "DESC");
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
        if (userRepository.existsByEmailIgnoreCase(request.getEmail())) {
            throw BusinessException.conflict("Email is already registered", "EMAIL_TAKEN");
        }
        User user = new User();
        user.setEmail(request.getEmail().toLowerCase());
        user.setDisplayName(request.getDisplayName());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(roleCatalog.require(request.getRole()));
        user.setDescription(blankToNull(request.getDescription()));
        user.setJobTitle(blankToNull(request.getJobTitle()));
        user.setLocation(blankToNull(request.getLocation()));
        user.setPhoneNumber(blankToNull(request.getPhoneNumber()));
        user.setWebsite(blankToNull(request.getWebsite()));
        user.setBirthDate(request.getBirthDate());
        User saved = userRepository.save(user);
        audit("CREATE", saved, "role=" + saved.getRole());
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
        if (request.getRole() != null) request.setRole(roleCatalog.require(request.getRole()));
        String oldAvatar = user.getAvatarUrl();
        userMapper.updateEntity(request, user);
        User saved = userRepository.save(user);
        mediaService.deleteReplaced(oldAvatar, saved.getAvatarUrl());
        audit("UPDATE", saved, "role=" + saved.getRole() + ", status=" + saved.getStatus());
        return userMapper.toResponse(saved);
    }

    @org.springframework.beans.factory.annotation.Value("${app.default-password:88889999}")
    private String defaultPassword;

    @Override
    public ResetPasswordResponse resetPassword(UUID id) {
        User user = find(id);
        if (securityUtils.currentUserId().equals(id)) {
            throw BusinessException.badRequest(
                    "Use Change password in your profile to change your own password");
        }
        user.setPassword(passwordEncoder.encode(defaultPassword));
        user.setHasPassword(true);
        user.refreshAuthProvider();
        userRepository.save(user);
        audit("RESET_PASSWORD", user, "reset to the default password");
        return new ResetPasswordResponse(defaultPassword);
    }

    @Override
    public UserResponse deleteUser(UUID id) {
        User user = find(id);
        if (securityUtils.currentUserId().equals(id)) {
            throw BusinessException.badRequest("You cannot delete your own account");
        }
        user.softDelete();
        userRepository.save(user);
        audit("DELETE", user, null);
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
        if (request.getDisplayName() != null) user.setDisplayName(request.getDisplayName());
        String oldAvatar = user.getAvatarUrl();
        String oldCover = user.getCoverUrl();
        if (request.getAvatarUrl() != null)
            user.setAvatarUrl(mediaUrls.toStored(request.getAvatarUrl()));
        if (request.getCoverUrl() != null)
            user.setCoverUrl(mediaUrls.toStored(request.getCoverUrl()));
        if (request.getDescription() != null) user.setDescription(request.getDescription());
        if (request.getPhoneNumber() != null)
            user.setPhoneNumber(blankToNull(request.getPhoneNumber()));
        if (request.getLocation() != null) user.setLocation(blankToNull(request.getLocation()));
        if (request.getWebsite() != null) user.setWebsite(blankToNull(request.getWebsite()));
        if (request.getJobTitle() != null) user.setJobTitle(blankToNull(request.getJobTitle()));
        if (request.getBirthDate() != null) user.setBirthDate(request.getBirthDate());
        User saved = userRepository.save(user);
        mediaService.deleteReplaced(oldAvatar, saved.getAvatarUrl());
        mediaService.deleteReplaced(oldCover, saved.getCoverUrl());
        return userMapper.toResponse(saved);
    }

    @Override
    public void changePassword(PasswordChangeRequest request) {
        User user = find(securityUtils.currentUserId());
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
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setHasPassword(true);
        user.refreshAuthProvider();
        userRepository.save(user);
    }

    private User find(UUID id) {
        return userRepository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("User not found"));
    }

    private void audit(String action, User user, String details) {
        auditLogService.record(
                securityUtils.currentEmail(), action, "USER", user.getId().toString(), details);
    }
}

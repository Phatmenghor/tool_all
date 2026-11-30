package com.shadowtools.features.auth.service.impl;

import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.auth.dto.filter.UserFilterRequest;
import com.shadowtools.features.auth.dto.request.PasswordChangeRequest;
import com.shadowtools.features.auth.dto.request.UserCreateRequest;
import com.shadowtools.features.auth.dto.response.UserResponse;
import com.shadowtools.features.auth.dto.update.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.update.UserUpdateRequest;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.auth.service.UserService;
import com.shadowtools.features.auth.specification.UserSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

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

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter) {
        Pageable pageable = PaginationUtils.createPageable(
                filter.getPageNo(), filter.getPageSize(), filter.getSortBy(), filter.getSortDirection());
        Page<User> page = userRepository.findAll(
                UserSpecification.filter(filter.getSearch(), filter.getRole(), filter.getStatus()), pageable);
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
        user.setRole(request.getRole());
        user.setPlan(request.getPlan() == null ? com.shadowtools.enums.user.Plan.FREE : request.getPlan());
        User saved = userRepository.save(user);
        audit("CREATE", saved, "role=" + saved.getRole());
        return userMapper.toResponse(saved);
    }

    @Override
    public UserResponse updateUser(UUID id, UserUpdateRequest request) {
        User user = find(id);
        User actor = securityUtils.getCurrentUser();
        if (actor.getId().equals(id) && ((request.getRole() != null && request.getRole() != user.getRole())
                || (request.getStatus() != null && request.getStatus() != Status.ACTIVE))) {
            throw BusinessException.badRequest("You cannot change your own role or deactivate yourself");
        }
        userMapper.updateEntity(request, user);
        User saved = userRepository.save(user);
        audit("UPDATE", saved, "role=" + saved.getRole() + ", status=" + saved.getStatus());
        return userMapper.toResponse(saved);
    }

    @Override
    public UserResponse deleteUser(UUID id) {
        User user = find(id);
        if (securityUtils.getCurrentUser().getId().equals(id)) {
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
        return userMapper.toResponse(find(securityUtils.getCurrentUser().getId()));
    }

    @Override
    public UserResponse updateProfile(ProfileUpdateRequest request) {
        User user = find(securityUtils.getCurrentUser().getId());
        if (request.getDisplayName() != null) user.setDisplayName(request.getDisplayName());
        if (request.getAvatarUrl() != null) user.setAvatarUrl(request.getAvatarUrl());
        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    public void changePassword(PasswordChangeRequest request) {
        User user = find(securityUtils.getCurrentUser().getId());
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw BusinessException.badRequest("Current password is incorrect", "INVALID_PASSWORD", null);
        }
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }

    private User find(UUID id) {
        return userRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> BusinessException.notFound("User not found"));
    }

    private void audit(String action, User user, String details) {
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), action, "USER", user.getId().toString(), details);
    }
}

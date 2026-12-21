package com.shadowtools.features.auth.service;

import com.shadowtools.features.auth.specification.UserSpecification;
import com.shadowtools.enums.Status;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.auth.dto.UserDtos.ResetPasswordResponse;
import com.shadowtools.features.auth.dto.UserDtos.UserFilterRequest;
import com.shadowtools.features.auth.dto.UserDtos.PasswordChangeRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserCreateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserResponse;
import com.shadowtools.features.auth.dto.UserDtos.ProfileUpdateRequest;
import com.shadowtools.features.auth.dto.UserDtos.UserUpdateRequest;
import com.shadowtools.features.auth.mapper.UserMapper;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.shared.specification.BaseSpecification;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

public interface UserService {

    PaginationResponse<UserResponse> getAllUsers(UserFilterRequest filter);

    UserResponse getUserById(UUID id);

    UserResponse createUser(UserCreateRequest request);

    UserResponse updateUser(UUID id, UserUpdateRequest request);

    ResetPasswordResponse resetPassword(UUID id);

    UserResponse deleteUser(UUID id);

    UserResponse getProfile();

    UserResponse updateProfile(ProfileUpdateRequest request);

    void changePassword(PasswordChangeRequest request);
}

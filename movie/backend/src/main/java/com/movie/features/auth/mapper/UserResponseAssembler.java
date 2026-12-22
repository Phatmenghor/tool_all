package com.movie.features.auth.mapper;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.auth.dto.response.UserResponse;
import com.movie.features.auth.models.User;
import com.movie.shared.constant.StaffRoles;
import com.movie.shared.enums.EntityStatus;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Turns an account row (with its JSON profile) into the API response. */
@Component
@RequiredArgsConstructor
public class UserResponseAssembler {
    private static final String EMAIL_SEPARATOR = "@";
    private static final List<String> PROFILE_FIELDS =
            List.of("description", "phoneNumber", "birthDate");

    private final ObjectMapper json;
    private final UserMapper mapper;

    /** Maps the paged JPA account with its role name and JSON profile in one query. */
    public UserResponse toResponse(User user) {
        var values = new LinkedHashMap<String, Object>();
        values.put("public_id", user.getId());
        values.put("email", user.getEmail());
        values.put("display_name", user.getDisplayName());
        values.put("role", user.getRole());
        values.put("role_name", user.getRoleName());
        values.put("status", user.getStatus().name());
        values.put("last_login_at", user.getLastLoginAt());
        values.put("created_at", user.getCreatedAt());
        values.put("updated_at", user.getUpdatedAt());
        values.put("created_by", user.getCreatedBy());
        values.put("updated_by", user.getUpdatedBy());
        values.put("profile", user.getProfile());
        values.put("avatar_url", user.getAvatarUrl());
        values.put("cover_url", user.getCoverUrl());
        return toResponse(values);
    }

    /** Adds the display name fallback, admin access flag and flattened profile fields. */
    public UserResponse toResponse(Map<String, Object> row) {
        var values = new LinkedHashMap<>(row);
        boolean active = EntityStatus.ACTIVE.name().equals(row.get("status"));
        String email = (String) row.get("email");

        // The name falls back to the part of the email before the @.
        values.put(
                "displayName",
                row.get("display_name") == null
                        ? email.split(EMAIL_SEPARATOR, 2)[0]
                        : row.get("display_name"));
        values.put("adminAccess", active && StaffRoles.isStaff((String) row.get("role")));

        // Profile fields live in one JSON column.
        try {
            var profile = json.readTree(row.get("profile").toString());
            for (String field : PROFILE_FIELDS) values.put(field, profile.path(field).asText(null));
        } catch (IOException exception) {
            throw new IllegalStateException("Cannot read profile", exception);
        }
        return mapper.toResponse(values);
    }
}

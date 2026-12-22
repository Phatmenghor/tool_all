package com.movie.support;

import com.movie.shared.enums.EntityStatus;
import com.movie.features.auth.dto.response.RoleResponse;
import com.movie.features.auth.dto.response.UserResponse;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/** Sample response objects. */
public final class TestData {
    public static final UUID ID = UUID.fromString("11111111-1111-1111-1111-111111111111");

    private TestData() {}

    public static UserResponse user() {
        return new UserResponse(
                ID,
                "admin@movie.local",
                "Admin",
                "ADMIN",
                "Administrator",
                true,
                EntityStatus.ACTIVE,
                true,
                "LOCAL",
                null,
                Instant.EPOCH,
                Instant.EPOCH,
                "system",
                "system",
                null,
                null,
                null,
                null,
                null);
    }

    public static RoleResponse role() {
        return new RoleResponse(
                ID,
                "EDITOR",
                "Editor",
                "Edits the catalog",
                2,
                Instant.EPOCH,
                Instant.EPOCH,
                "system",
                "system");
    }

    public static MovieResponse movie() {
        return new MovieResponse(
                ID,
                "Example",
                new BigDecimal("7.5"),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public static CategoryResponse category() {
        return new CategoryResponse(
                ID,
                "Action",
                "សកម្មភាព",
                null,
                null,
                1,
                "ACTIVE",
                LocalDateTime.MIN,
                LocalDateTime.MIN);
    }
}

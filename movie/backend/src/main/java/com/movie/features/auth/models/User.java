package com.movie.features.auth.models;

import com.fasterxml.jackson.databind.JsonNode;
import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.shared.enums.EntityStatus;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.Formula;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/** Staff account; {@code status} decides whether it may sign in. */
@Getter
@Setter
@Entity
@Table(name = "users")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", updatable = false, nullable = false))
public class User extends BaseUUIDEntity {
    @Column(name = "id", insertable = false, updatable = false)
    private Long legacyId;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EntityStatus status = EntityStatus.ACTIVE;

    private String email;
    private String displayName;
    private String role;
    private Instant lastLoginAt;

    @Column(columnDefinition = "text")
    private String avatarUrl;

    @Column(columnDefinition = "text")
    private String coverUrl;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private JsonNode profile;

    @Formula("(select r.name from roles r where r.code = role)")
    private String roleName;
}

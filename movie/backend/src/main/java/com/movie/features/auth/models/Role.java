package com.movie.features.auth.models;

import com.movie.shared.domain.BaseUUIDEntity;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.Formula;

@Getter
@Setter
@Entity
@Table(name = "roles")
public class Role extends BaseUUIDEntity {
    private String code;
    private String name;
    private String description;

    @Formula(
            "(select count(*) from users u where u.role=code and not u.is_deleted)")
    private long userCount;
}

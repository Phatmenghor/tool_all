package com.movie.features.auth.dto.filter;

import com.movie.shared.dto.PageFilter;
import com.movie.shared.enums.EntityStatus;

import jakarta.validation.constraints.Size;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Search, paging and role/status filters for the user list (ordered by createdAt). */
@Data
@EqualsAndHashCode(callSuper = true)
public class UserFilterRequest extends PageFilter {
    @Size(max = 50)
    private String role;

    private EntityStatus status;

    @Size(max = 20)
    private String authProvider;
}

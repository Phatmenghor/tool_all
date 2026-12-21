package com.movie.features.auth.dto.filter;

import com.movie.shared.dto.PageFilter;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Search, paging, sorting and role/status filters for the user list. */
@Data
@EqualsAndHashCode(callSuper = true)
public class UserFilterRequest extends PageFilter {
    @Size(max = 50)
    private String role;

    @Pattern(regexp = "ACTIVE|INACTIVE")
    private String status;

    @Size(max = 20)
    private String authProvider;
}

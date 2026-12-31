package com.shadowtools.features.identity.auth.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * Create and update body. The code is required on create and ignored on update (codes are
 * immutable).
 */
@Data
public class RoleRequest {

    @Pattern(
            regexp = "^[A-Za-z][A-Za-z0-9_]{1,49}$",
            message = "Code: letters, digits, underscore (2-50)")
    private String code;

    @NotBlank(message = "Name is required")
    @Size(max = 100)
    private String name;

    @Size(max = 500)
    private String description;
}

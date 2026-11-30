package com.shadowtools.features.auth.dto.request;

import com.shadowtools.enums.user.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UserCreateRequest {
    @NotBlank @Email @Size(max = 255) private String email;
    @NotBlank @Size(max = 120) private String displayName;
    @NotBlank @Size(min = 8, max = 100) private String password;
    @NotNull private Role role;
    private com.shadowtools.enums.user.Plan plan = com.shadowtools.enums.user.Plan.FREE;
}

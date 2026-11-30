package com.shadowtools.features.auth.dto.update;

import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UserUpdateRequest {
    @Size(max = 120) private String displayName;
    private Role role;
    private Status status;
    @Size(max = 1000) private String avatarUrl;
    private com.shadowtools.enums.user.Plan plan;
}

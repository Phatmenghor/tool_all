package com.shadowtools.features.auth.dto.update;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ProfileUpdateRequest {
    @Size(max = 120) private String displayName;
    @Size(max = 1000) private String avatarUrl;
}

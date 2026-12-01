package com.shadowtools.features.auth.dto.update;

import com.shadowtools.enums.common.Status;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UserUpdateRequest {
    @Size(max = 120) private String displayName;
    private String role;
    private Status status;
    @Size(max = 1000) private String avatarUrl;
    @jakarta.validation.constraints.Size(max = 500) private String description;
    @jakarta.validation.constraints.Size(max = 120) private String jobTitle;
    @jakarta.validation.constraints.Size(max = 120) private String location;
    @jakarta.validation.constraints.Size(max = 30) @jakarta.validation.constraints.Pattern(regexp = "^$|^[+0-9 ()-]{5,30}$", message = "Enter a valid phone number") private String phoneNumber;
    @jakarta.validation.constraints.Size(max = 255) @jakarta.validation.constraints.Pattern(regexp = "^$|^https?://\\S+$", message = "Website must start with http:// or https://") private String website;
    @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
}

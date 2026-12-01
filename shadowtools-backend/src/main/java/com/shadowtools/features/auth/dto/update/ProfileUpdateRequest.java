package com.shadowtools.features.auth.dto.update;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ProfileUpdateRequest {
    @Size(max = 120) private String displayName;
    @Size(max = 1000) private String avatarUrl;
    @Size(max = 1000) private String coverUrl;
    @Size(max = 500) private String description;
    @Size(max = 30) @jakarta.validation.constraints.Pattern(regexp = "^$|^[+0-9 ()-]{5,30}$", message = "Enter a valid phone number") private String phoneNumber;
    @Size(max = 120) private String location;
    @Size(max = 255) @jakarta.validation.constraints.Pattern(regexp = "^$|^https?://\\S+$", message = "Website must start with http:// or https://") private String website;
    @Size(max = 120) private String jobTitle;
    @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
}

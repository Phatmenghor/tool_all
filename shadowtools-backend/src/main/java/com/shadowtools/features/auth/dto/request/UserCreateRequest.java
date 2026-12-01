package com.shadowtools.features.auth.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UserCreateRequest {
    @NotBlank @Email @Size(max = 255) private String email;
    @NotBlank @Size(max = 120) private String displayName;
    @NotBlank @Size(min = 8, max = 100) private String password;
    @NotBlank private String role;
    @jakarta.validation.constraints.Size(max = 500) private String description;
    @jakarta.validation.constraints.Size(max = 120) private String jobTitle;
    @jakarta.validation.constraints.Size(max = 120) private String location;
    @jakarta.validation.constraints.Size(max = 30) @jakarta.validation.constraints.Pattern(regexp = "^$|^[+0-9 ()-]{5,30}$", message = "Enter a valid phone number") private String phoneNumber;
    @jakarta.validation.constraints.Size(max = 255) @jakarta.validation.constraints.Pattern(regexp = "^$|^https?://\\S+$", message = "Website must start with http:// or https://") private String website;
    @jakarta.validation.constraints.Past private java.time.LocalDate birthDate;
}

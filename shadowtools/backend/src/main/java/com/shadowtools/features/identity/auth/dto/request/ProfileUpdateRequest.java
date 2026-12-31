package com.shadowtools.features.identity.auth.dto.request;

import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Data;

/** Editable fields accepted from the signed-in account owner. */
@Data
public class ProfileUpdateRequest {

    @Size(max = 120)
    private String fullName;

    @Size(max = 1000)
    private String avatarUrl;

    @Size(max = 1000)
    private String coverUrl;

    @Size(max = 500)
    private String description;

    @Size(max = 30)
    @Pattern(regexp = "^$|^[+0-9 ()-]{5,30}$", message = "Enter a valid phone number")
    private String phoneNumber;

    @Size(max = 120)
    private String location;

    @Size(max = 255)
    @Pattern(regexp = "^$|^https?://\\S+$", message = "Website must start with http:// or https://")
    private String website;

    @Size(max = 120)
    private String jobTitle;

    @Past private LocalDate birthDate;
}

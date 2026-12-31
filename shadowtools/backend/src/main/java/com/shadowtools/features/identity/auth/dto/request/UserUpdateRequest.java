package com.shadowtools.features.identity.auth.dto.request;

import com.shadowtools.enums.Status;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Data;

/** Editable fields supplied by an administrator updating a user. */
@Data
public class UserUpdateRequest {

    @Size(max = 120)
    private String fullName;

    private String role;
    private Status status;

    @Size(max = 1000)
    private String avatarUrl;

    @Size(max = 1000)
    private String coverUrl;

    @Size(max = 500)
    private String description;

    @Size(max = 120)
    private String jobTitle;

    @Size(max = 120)
    private String location;

    @Size(max = 30)
    @Pattern(regexp = "^$|^[+0-9 ()-]{5,30}$", message = "Enter a valid phone number")
    private String phoneNumber;

    @Size(max = 255)
    @Pattern(regexp = "^$|^https?://\\S+$", message = "Website must start with http:// or https://")
    private String website;

    @Past private LocalDate birthDate;
}

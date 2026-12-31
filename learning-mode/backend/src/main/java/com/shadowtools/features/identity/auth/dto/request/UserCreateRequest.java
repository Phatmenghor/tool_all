package com.shadowtools.features.identity.auth.dto.request;

import com.shadowtools.shared.validation.BcryptPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Data;

/** Account information supplied by an administrator creating a user. */
@Data
public class UserCreateRequest {

    @NotBlank
    @Email
    @Size(max = 255)
    private String email;

    @NotBlank
    @Size(max = 120)
    private String fullName;

    @NotBlank
    @Size(min = 8, max = 100)
    @BcryptPassword
    private String password;

    @NotBlank private String role;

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

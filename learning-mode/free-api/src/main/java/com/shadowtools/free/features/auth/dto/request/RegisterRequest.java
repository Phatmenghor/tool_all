package com.shadowtools.free.features.auth.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Null;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of POST /auth/register. */
@Data
public class RegisterRequest {

    @NotBlank(message = "username is required")
    @Pattern(regexp = "[a-zA-Z0-9_-]{3,50}", message = "username must be 3 to 50 letters, digits, - or _")
    private String username;

    @NotBlank(message = "email is required")
    @Size(max = 199, message = "email must be shorter than 200 characters")
    @Pattern(regexp = "[^ @]+@[^ @]+[.][^ @]+", message = "email is not valid")
    private String email;

    @NotBlank(message = "password is required")
    private String password;

    /** Registering cannot choose a role; sending one is refused. */
    @Null(message = "roleId cannot be set when registering")
    private Object roleId;
}

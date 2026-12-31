package com.shadowtools.features.identity.auth.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** A Google identity credential submitted for sign-in. */
@Data
public class GoogleLoginRequest {

    /** The Google Identity Services credential (an RS256 ID token). */
    @NotBlank(message = "Google credential is required")
    @Size(max = 8000)
    private String idToken;
}

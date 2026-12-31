package com.shadowtools.features.identity.auth.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/** The refresh credential used to renew or end a session. */
@Data
public class RefreshTokenRequest {

    @NotBlank(message = "Refresh token is required")
    private String refreshToken;
}

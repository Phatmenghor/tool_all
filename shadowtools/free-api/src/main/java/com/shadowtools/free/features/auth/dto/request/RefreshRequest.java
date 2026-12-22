package com.shadowtools.free.features.auth.dto.request;

import lombok.Data;

/** Body of POST /auth/refresh. */
@Data
public class RefreshRequest {

    private String refreshToken;
}

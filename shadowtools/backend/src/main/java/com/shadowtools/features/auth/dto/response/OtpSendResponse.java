package com.shadowtools.features.auth.dto.response;

import lombok.Value;

/** Delivery receipt returned after issuing an email verification code. */
@Value
public class OtpSendResponse {

    boolean sent;
    int expiresInSeconds;
    String delivery;
}

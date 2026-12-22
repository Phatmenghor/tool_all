package com.shadowtools.features.auth.dto.response;

import lombok.Value;

/** Confirmation returned after verifying an email verification code. */
@Value
public class OtpVerifyResponse {

    boolean verified;
}

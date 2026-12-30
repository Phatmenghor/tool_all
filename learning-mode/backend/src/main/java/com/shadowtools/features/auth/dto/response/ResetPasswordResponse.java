package com.shadowtools.features.auth.dto.response;

import lombok.Value;

/** Admin reset result: a newly generated password under the existing defaultPassword field. */
@Value
public class ResetPasswordResponse {

    String defaultPassword;
}

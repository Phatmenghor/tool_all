package com.shadowtools.features.auth.dto.response;

import lombok.Value;

/** Admin reset result: the default password the user can now sign in with. */
@Value
public class ResetPasswordResponse {

    String defaultPassword;
}

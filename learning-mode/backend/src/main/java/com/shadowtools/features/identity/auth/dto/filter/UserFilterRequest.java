package com.shadowtools.features.identity.auth.dto.filter;

import com.shadowtools.enums.AuthProvider;
import com.shadowtools.enums.Status;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for the administrator user list. */
@EqualsAndHashCode(callSuper = true)
@Data
public class UserFilterRequest extends BaseFilterRequest {

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
    private String role;

    private Status status;

    /** Optional sign-in method filter: LOCAL, GOOGLE or BOTH. */
    private AuthProvider authProvider;
}

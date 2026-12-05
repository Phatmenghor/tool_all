package com.shadowtools.features.auth.dto.filter;

import com.shadowtools.enums.common.Status;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

@EqualsAndHashCode(callSuper = true)
@Data
public class UserFilterRequest extends BaseFilterRequest {
    private String role;
    private Status status;
    /** Optional sign-in method filter: LOCAL, GOOGLE or BOTH. */
    private String authProvider;
}

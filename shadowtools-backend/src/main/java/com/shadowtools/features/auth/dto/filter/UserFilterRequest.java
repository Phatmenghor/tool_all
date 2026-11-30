package com.shadowtools.features.auth.dto.filter;

import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

@EqualsAndHashCode(callSuper = true)
@Data
public class UserFilterRequest extends BaseFilterRequest {
    private Role role;
    private Status status;
    private com.shadowtools.enums.user.Plan plan;
}

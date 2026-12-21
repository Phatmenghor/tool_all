package com.shadowtools.free.features.roles.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "roles",
        protectedIdsThrough = 2,
        constraints = {ROLE})
public class Role extends BaseEntity {
    private String code;
}

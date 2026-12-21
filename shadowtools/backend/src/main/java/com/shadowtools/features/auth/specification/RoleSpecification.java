package com.shadowtools.features.auth.specification;

import com.shadowtools.features.auth.dto.RoleDtos.RoleFilterRequest;
import com.shadowtools.features.auth.models.Role;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Admin role list: not deleted, search on name, code and description. */
public final class RoleSpecification extends BaseSpecification {
    private RoleSpecification() {}

    public static Specification<Role> filter(RoleFilterRequest f) {
        return Specification.<Role>where(active())
                .and(search(f.getSearch(), "name", "code", "description"));
    }
}

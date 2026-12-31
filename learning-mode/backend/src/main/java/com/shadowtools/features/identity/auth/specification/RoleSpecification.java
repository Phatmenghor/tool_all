package com.shadowtools.features.identity.auth.specification;

import com.shadowtools.shared.dto.SearchFilterRequest;
import com.shadowtools.features.identity.auth.models.Role;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Admin role list: not deleted, search on name, code and description. */
public final class RoleSpecification extends BaseSpecification {
    private RoleSpecification() {}

    public static Specification<Role> filter(SearchFilterRequest f) {
        return BaseSpecification.<Role>active()
                .and(search(f.getSearch(), "name", "code", "description"));
    }
}

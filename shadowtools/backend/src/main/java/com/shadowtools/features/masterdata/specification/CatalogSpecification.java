package com.shadowtools.features.masterdata.specification;

import com.shadowtools.features.masterdata.dto.filter.CatalogFilterRequest;
import com.shadowtools.features.masterdata.models.ToolCatalog;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Admin catalog list: not deleted, optional status, search on name, slug and description. */
public final class CatalogSpecification extends BaseSpecification {
    private CatalogSpecification() {}

    public static Specification<ToolCatalog> filter(CatalogFilterRequest f) {
        return Specification.<ToolCatalog>where(active())
                .and(equalIfPresent("status", f.getStatus()))
                .and(search(f.getSearch(), "name", "slug", "description"));
    }
}

package com.shadowtools.features.masterdata.specification;

import com.shadowtools.features.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Admin category list: not deleted, optional status, search on name, slug and description. */
public final class CategorySpecification extends BaseSpecification {
    private CategorySpecification() {}

    public static Specification<ToolCategory> filter(CategoryFilterRequest f) {
        return Specification.<ToolCategory>where(active())
                .and(equalIfPresent("status", f.getStatus()))
                .and(search(f.getSearch(), "name", "slug", "description"));
    }
}

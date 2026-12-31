package com.shadowtools.features.catalog.masterdata.specification;

import com.shadowtools.features.catalog.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.catalog.masterdata.models.ToolCategory;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

/** Admin category list: not deleted, optional status, search on name, slug and description. */
public final class CategorySpecification extends BaseSpecification {
    private CategorySpecification() {}

    public static Specification<ToolCategory> filter(CategoryFilterRequest f) {
        return BaseSpecification.<ToolCategory>active()
                .and(equalIfPresent("status", f.getStatus()))
                .and(equalIfPresent("level", f.getLevel()))
                .and(equalIfPresent("parent.id", f.getParentId()))
                .and((root, query, cb) -> f.getParentIds() == null || f.getParentIds().isEmpty()
                        ? cb.conjunction()
                        : root.get("parent").get("id").in(f.getParentIds()))
                .and((root, query, cb) -> f.getMinLevel() == null
                        ? cb.conjunction()
                        : cb.greaterThanOrEqualTo(root.<Integer>get("level"), f.getMinLevel()))
                .and(search(f.getSearch(), "name", "slug", "description"));
    }
}

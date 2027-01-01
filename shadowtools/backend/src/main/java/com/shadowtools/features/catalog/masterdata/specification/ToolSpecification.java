package com.shadowtools.features.catalog.masterdata.specification;

import com.shadowtools.features.catalog.masterdata.component.ToolStrategies;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.catalog.masterdata.models.ToolCategoryLink;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.shared.specification.BaseSpecification;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;

import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Tool search filters. Public callers only ever see active, enabled, published, usable tools. */
public final class ToolSpecification extends BaseSpecification {
    private ToolSpecification() {}

    /** Tool statuses that people can actually use. */
    public static final List<ToolStatus> USABLE =
            List.of(ToolStatus.IMPLEMENTED, ToolStatus.TESTED, ToolStatus.READY);

    /**
     * Every category status but DISABLED. Keep this an IN list: with "status &lt;&gt; ?" PostgreSQL's generic
     * plan estimates no matching category while all categories share one status, and then nested-loops
     * millions of rows (public lists took 10 to 30 seconds).
     */
    private static final List<CategoryStatus> VISIBLE_NODES =
            List.copyOf(EnumSet.complementOf(EnumSet.of(CategoryStatus.DISABLED)));

    /** Tools placed in, or linked into, any of the given nodes (a node and its descendants). */
    public static Specification<ToolDefinition> inNodes(Set<UUID> nodeIds) {
        return (r, q, cb) -> {
            if (nodeIds.isEmpty()) return cb.disjunction();
            Subquery<UUID> linked = q.subquery(UUID.class);
            Root<ToolCategoryLink> l = linked.from(ToolCategoryLink.class);
            linked.select(l.get("tool").get("id"))
                    .where(
                            cb.equal(l.get("tool"), r),
                            cb.isFalse(l.get("isDeleted")),
                            l.get("category").get("id").in(nodeIds));
            return cb.or(
                    r.get("category").get("id").in(nodeIds),
                    r.get("subcategory").get("id").in(nodeIds),
                    cb.exists(linked));
        };
    }

    public static Specification<ToolDefinition> filter(ToolFilterRequest f, boolean admin) {
        return filter(f, admin, List.of());
    }

    /**
     * @param nodeFilters one id set per requested node slug (category, subcategory); a tool
     *     must match every set
     */
    public static Specification<ToolDefinition> filter(
            ToolFilterRequest f, boolean admin, List<Set<UUID>> nodeFilters) {
        Specification<ToolDefinition> s =
                BaseSpecification.<ToolDefinition>active()
                        .and(
                                (r, q, cb) ->
                                        admin
                                                ? (f.getActive() == null
                                                        ? cb.conjunction()
                                                        : cb.equal(r.get("active"), f.getActive()))
                                                : cb.isTrue(r.get("active")));
        if (!admin) {
            s = s.and((r, q, cb) -> cb.isTrue(r.get("enabled")));
            s = s.and((r, q, cb) -> cb.isTrue(r.get("published")));
            s = s.and((r, q, cb) -> cb.isFalse(r.get("archived")));
            s = s.and((r, q, cb) -> r.get("category").get("status").in(VISIBLE_NODES));
            s = s.and((r, q, cb) -> r.get("subcategory").get("status").in(VISIBLE_NODES));
            s = s.and((r, q, cb) -> r.get("status").in(USABLE)); // public: only tools people can
            // actually use
        }
        s =
                s.and(equalIfPresent("status", f.getStatus()));
        for (Set<UUID> ids : nodeFilters) s = s.and(inNodes(ids));
        if (f.getSlugs() != null && !f.getSlugs().isEmpty())
            s = s.and((r, q, cb) -> r.get("slug").in(f.getSlugs()));
        if (Boolean.TRUE.equals(f.getFeatured()))
            s = s.and((r, q, cb) -> cb.isTrue(r.get("featured")));
        if (Boolean.TRUE.equals(f.getPopular()))
            s = s.and((r, q, cb) -> cb.isTrue(r.get("popularFlag")));
        if (f.getStrategy() != null && !f.getStrategy().isBlank()) {
            String st = f.getStrategy().trim().toUpperCase(Locale.ROOT);
            s =
                    switch (st) {
                        case "FRONTEND", "CLIENT" ->
                                s.and(
                                        (r, q, cb) ->
                                                cb.equal(
                                                        r.get("strategy"),
                                                        ToolStrategies.CLIENT_SIDE));
                        default -> s.and((r, q, cb) -> cb.equal(r.get("strategy"), st));
                    };
        }
        if (Boolean.TRUE.equals(f.getUsableOnly()))
            s = s.and((r, q, cb) -> r.get("status").in(USABLE));
        return s.and(search(f.getSearch(), "name", "shortDescription", "keywords", "slug"));
    }
}

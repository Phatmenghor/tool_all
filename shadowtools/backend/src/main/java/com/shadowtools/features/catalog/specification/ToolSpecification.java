package com.shadowtools.features.catalog.specification;

import com.shadowtools.features.catalog.component.ToolStrategies;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolFilterRequest;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.shared.specification.BaseSpecification;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Locale;

/** Tool search filters. Public callers only ever see active, enabled, published, usable tools. */
public final class ToolSpecification extends BaseSpecification {
    private ToolSpecification() {}

    /** Tool statuses that people can actually use. */
    public static final List<ToolStatus> USABLE =
            List.of(ToolStatus.IMPLEMENTED, ToolStatus.TESTED, ToolStatus.READY);

    public static Specification<ToolDefinition> filter(ToolFilterRequest f, boolean admin) {
        Specification<ToolDefinition> s =
                Specification.<ToolDefinition>where(active())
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
            s =
                    s.and(
                            (r, q, cb) ->
                                    cb.notEqual(
                                            r.get("category").get("status"),
                                            CategoryStatus.DISABLED));
            s = s.and((r, q, cb) -> r.get("status").in(USABLE)); // public: only tools people can
            // actually use
        }
        s =
                s.and(equalIfPresent("category.slug", f.getCategorySlug()))
                        .and(equalIfPresent("group.slug", f.getGroupSlug()))
                        .and(equalIfPresent("status", f.getStatus()));
        if (f.getStrategy() != null && !f.getStrategy().isBlank()) {
            String st = f.getStrategy().trim().toUpperCase(Locale.ROOT);
            s =
                    switch (st) {
                        case "PYTHON" ->
                                s.and(
                                        (r, q, cb) ->
                                                cb.or(
                                                        cb.isNull(r.get("strategy")),
                                                        r.get("strategy")
                                                                .in(
                                                                        List.of(
                                                                                ToolStrategies
                                                                                        .SERVER_PYTHON,
                                                                                ToolStrategies
                                                                                        .PYTHON_WORKER))));
                        case "SPRING" ->
                                s.and(
                                        (r, q, cb) ->
                                                r.get("strategy")
                                                        .in(
                                                                List.of(
                                                                        ToolStrategies.JAVA_BACKEND,
                                                                        "SERVER_JAVA")));
                        case "FRONTEND" ->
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

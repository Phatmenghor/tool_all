package com.shadowtools.features.engagement.usage.specification;

import com.shadowtools.features.engagement.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.engagement.usage.models.ToolUsageLog;
import com.shadowtools.shared.specification.BaseSpecification;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Locale;

/** Builds the admin usage-record search from a filter. */
public final class ToolUsageSpecification extends BaseSpecification {

    private ToolUsageSpecification() {}

    public static Specification<ToolUsageLog> filter(ToolUsageFilterRequest f) {
        Specification<ToolUsageLog> s = BaseSpecification.<ToolUsageLog>active();

        // Only the listed tools.
        List<String> slugs = cleanSlugs(f.getToolSlugs());
        if (!slugs.isEmpty()) s = s.and((r, q, cb) -> r.get("toolSlug").in(slugs));

        // Only one category (category).
        if (f.getCategorySlug() != null && !f.getCategorySlug().isBlank()) {
            String category = f.getCategorySlug().trim().toLowerCase(Locale.ROOT);
            s =
                    s.and(
                            (r, q, cb) ->
                                    cb.equal(
                                            r.join("tool", JoinType.INNER)
                                                    .join("category", JoinType.INNER)
                                                    .get("slug"),
                                            category));
        }

        // Signed-in users only, or guests only.
        if (f.getActor() != null && !f.getActor().isBlank()) {
            boolean registered = "REGISTERED".equalsIgnoreCase(f.getActor());
            s =
                    s.and(
                            (r, q, cb) ->
                                    registered
                                            ? cb.isNotNull(r.get("user"))
                                            : cb.isNull(r.get("user")));
        }

        // One user.
        if (f.getUserId() != null)
            s = s.and((r, q, cb) -> cb.equal(r.get("user").get("id"), f.getUserId()));

        // One source.
        s = s.and(equalIfPresent("source", f.getSource()));

        // Test rows only, or none.
        if (f.getTest() != null)
            s = s.and((r, q, cb) -> cb.equal(r.get("testRecord"), f.getTest()));

        // Opened from this time.
        if (f.getFrom() != null)
            s = s.and((r, q, cb) -> cb.greaterThanOrEqualTo(r.get("occurredAt"), f.getFrom()));

        // Opened until this time.
        if (f.getTo() != null)
            s = s.and((r, q, cb) -> cb.lessThanOrEqualTo(r.get("occurredAt"), f.getTo()));

        // Free text over the tool and the user.
        String pattern = likePattern(f.getSearch());
        if (pattern != null) {
            s =
                    s.and(
                            (r, q, cb) -> {
                                Join<Object, Object> tool = r.join("tool", JoinType.INNER);
                                Join<Object, Object> user = r.join("user", JoinType.LEFT);
                                return cb.or(
                                        likeLower(cb, r.get("toolSlug"), pattern),
                                        likeLower(cb, tool.get("name"), pattern),
                                        likeLower(cb, user.get("email"), pattern),
                                        likeLower(cb, user.get("fullName"), pattern));
                            });
        }
        return s;
    }

    private static Predicate likeLower(
            jakarta.persistence.criteria.CriteriaBuilder cb,
            jakarta.persistence.criteria.Expression<?> field,
            String pattern) {
        return cb.like(cb.lower(cb.coalesce(field.as(String.class), "")), pattern);
    }

    private static List<String> cleanSlugs(List<String> slugs) {
        if (slugs == null) return List.of();
        return slugs.stream()
                .filter(v -> v != null && !v.isBlank())
                .map(v -> v.trim().toLowerCase(Locale.ROOT))
                .distinct()
                .toList();
    }
}

package com.shadowtools.features.testing.specification;

import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestSource;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.component.ToolStrategies;
import com.shadowtools.features.masterdata.models.ToolCategoryLink;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.models.ToolTestHistory;
import com.shadowtools.features.testing.models.ToolTestState;
import com.shadowtools.shared.specification.BaseSpecification;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/** Server-side filtering and sorting of testing states joined to their tools. */
public final class ToolTestSpecification extends BaseSpecification {
    private ToolTestSpecification() {}

    private static final ZoneId ZONE = ZoneId.of("Asia/Phnom_Penh");

    private static final List<TestStatus> AWAITING_REVIEW =
            List.of(TestStatus.NOT_TESTED, TestStatus.IN_PROGRESS, TestStatus.RETEST_REQUIRED);

    private static final List<OverallStatus> UNRESOLVED = List.of(
            OverallStatus.FAILED, OverallStatus.BLOCKED, OverallStatus.PARTIAL, OverallStatus.RETEST_REQUIRED);

    /** @param nodeFilters one category-node id set per requested slug; a tool must match every set */
    public static Specification<ToolTestState> filter(TestFilterRequest f, List<Set<UUID>> nodeFilters) {
        Instant from = instant(f.getTestedFrom(), false);
        Instant to = instant(f.getTestedTo(), true);
        return (r, q, cb) -> {
            Join<ToolTestState, ToolDefinition> tool = r.join("tool");
            List<Predicate> all = new ArrayList<>();
            all.add(cb.isFalse(tool.get("isDeleted")));
            if (f.getToolIds() != null && !f.getToolIds().isEmpty()) all.add(r.get("toolId").in(f.getToolIds()));
            String like = likePattern(f.getSearch());
            if (like != null) {
                all.add(cb.or(cb.like(cb.lower(tool.get("name")), like), cb.like(cb.lower(tool.get("slug")), like)));
            }
            for (Set<UUID> ids : nodeFilters) all.add(inNodes(ids, tool, q, cb));
            if (f.getToolStatus() != null) all.add(cb.equal(tool.get("status"), f.getToolStatus()));
            if (has(f.getStrategy())) {
                String strategy = f.getStrategy().trim().toUpperCase(Locale.ROOT);
                if (strategy.equals("FRONTEND") || strategy.equals("CLIENT")) strategy = ToolStrategies.CLIENT_SIDE;
                all.add(cb.equal(tool.get("strategy"), strategy));
            }
            if (f.getAutomatedStatus() != null) all.add(cb.equal(r.get("automatedStatus"), f.getAutomatedStatus()));
            if (f.getManualStatus() != null) all.add(cb.equal(r.get("manualStatus"), f.getManualStatus()));
            if (f.getOverallStatus() != null) all.add(cb.equal(r.get("overallStatus"), f.getOverallStatus()));
            if (f.getRetestRequired() != null) all.add(cb.equal(r.get("retestRequired"), f.getRetestRequired()));
            if (has(f.getTestedBy())) {
                all.add(cb.like(cb.lower(r.get("testedBy")), literal(f.getTestedBy()), '\\'));
            }
            if (from != null) all.add(cb.greaterThanOrEqualTo(r.<Instant>get("lastTestedAt"), from));
            if (to != null) all.add(cb.lessThan(r.<Instant>get("lastTestedAt"), to));
            if (has(f.getIssueType())) all.add(cb.equal(r.get("issueType"), f.getIssueType()));
            if (has(f.getSeverity())) all.add(cb.equal(r.get("severity"), f.getSeverity()));
            if (f.getHasRemarks() != null) {
                all.add(f.getHasRemarks() ? cb.isNotNull(r.get("remarks")) : cb.isNull(r.get("remarks")));
            }
            if (f.getHasUnresolved() != null) {
                Predicate unresolved = r.get("overallStatus").in(UNRESOLVED);
                all.add(f.getHasUnresolved() ? unresolved : cb.not(unresolved));
            }
            Predicate quick = quick(f.getQuickFilter(), r, q, cb);
            if (quick != null) all.add(quick);
            if (q.getResultType() == ToolTestState.class) {
                q.orderBy(order(f.getSortBy(), "ASC".equalsIgnoreCase(f.getSortDirection()), r, tool, cb));
            }
            return cb.and(all.toArray(Predicate[]::new));
        };
    }

    private static Predicate quick(
            String quick, Root<ToolTestState> r, CriteriaQuery<?> q, CriteriaBuilder cb) {
        if (!has(quick)) return null;
        Expression<TestStatus> auto = r.get("automatedStatus");
        Expression<TestStatus> manual = r.get("manualStatus");
        Expression<OverallStatus> overall = r.get("overallStatus");
        return switch (quick) {
            case "ALL" -> null;
            case "NEED_MY_REVIEW" -> needsReview(r, cb);
            case "PASSED" -> cb.equal(manual, TestStatus.PASSED);
            case "FAILED" -> cb.equal(overall, OverallStatus.FAILED);
            case "PARTIAL" -> cb.or(cb.equal(manual, TestStatus.PARTIAL), cb.equal(overall, OverallStatus.PARTIAL));
            case "NEVER_TESTED" ->
                    cb.and(cb.equal(auto, TestStatus.NOT_TESTED), cb.equal(manual, TestStatus.NOT_TESTED));
            case "RETEST_REQUIRED" -> cb.or(cb.isTrue(r.get("retestRequired")),
                    cb.equal(manual, TestStatus.RETEST_REQUIRED), cb.equal(auto, TestStatus.RETEST_REQUIRED));
            case "BLOCKED" -> cb.equal(overall, OverallStatus.BLOCKED);
            case "FULLY_VERIFIED" -> cb.equal(overall, OverallStatus.FULLY_VERIFIED);
            case "AUTO_PASSED_MANUAL_PENDING" -> cb.and(cb.equal(auto, TestStatus.PASSED), manual.in(AWAITING_REVIEW));
            case "AUTO_PASSED_MANUAL_FAILED" ->
                    cb.and(cb.equal(auto, TestStatus.PASSED), cb.equal(manual, TestStatus.FAILED));
            case "RECENTLY_UPDATED" -> recentlyUpdated(r, q, cb);
            default -> throw BusinessException.badRequest("Unknown quick filter: " + quick);
        };
    }

    /** A review or retest flag in the last seven days. Evidence imports touch every tool, so they do not count. */
    private static Predicate recentlyUpdated(Root<ToolTestState> r, CriteriaQuery<?> q, CriteriaBuilder cb) {
        Subquery<UUID> recent = q.subquery(UUID.class);
        Root<ToolTestHistory> h = recent.from(ToolTestHistory.class);
        recent.select(h.get("toolId")).where(
                cb.notEqual(h.get("source"), TestSource.AUTOMATED),
                cb.greaterThanOrEqualTo(h.<Instant>get("at"), Instant.now().minus(7, ChronoUnit.DAYS)));
        return r.get("toolId").in(recent);
    }

    /** Waiting for a person: no result yet, or a retest that only a manual result answers. */
    private static Predicate needsReview(Root<ToolTestState> r, CriteriaBuilder cb) {
        return cb.or(r.get("manualStatus").in(AWAITING_REVIEW),
                cb.isNotNull(r.get("retestAdminReason")), cb.isNotNull(r.get("retestManualReason")));
    }

    /** Tools whose manual review is finished and still stands. */
    public static Specification<ToolTestState> reviewed() {
        return (r, q, cb) -> cb.not(needsReview(r, cb));
    }

    private static Predicate inNodes(Set<UUID> ids, Join<ToolTestState, ToolDefinition> tool,
            CriteriaQuery<?> q, CriteriaBuilder cb) {
        if (ids.isEmpty()) return cb.disjunction();
        Subquery<UUID> linked = q.subquery(UUID.class);
        Root<ToolCategoryLink> l = linked.from(ToolCategoryLink.class);
        linked.select(l.get("tool").get("id"))
                .where(cb.isFalse(l.get("isDeleted")), l.get("category").get("id").in(ids));
        return cb.or(
                tool.get("category").get("id").in(ids),
                tool.get("subcategory").get("id").in(ids),
                tool.get("group").get("id").in(ids),
                tool.get("id").in(linked));
    }

    /** Empty values sort last in both directions; the slug keeps pages stable. */
    private static List<Order> order(String sortBy, boolean ascending, Root<ToolTestState> r,
            Join<ToolTestState, ToolDefinition> tool, CriteriaBuilder cb) {
        Expression<?> key = switch (sortBy == null || sortBy.isBlank() ? "createdAt" : sortBy) {
            case "name" -> tool.get("name");
            case "slug" -> tool.get("slug");
            case "createdAt" -> tool.get("createdAt");
            case "toolStatus" -> tool.get("status");
            case "strategy" -> tool.get("strategy");
            case "categoryName" -> tool.join("category").get("name");
            case "automatedStatus" -> r.get("automatedStatus");
            case "manualStatus" -> r.get("manualStatus");
            case "overallStatus" -> r.get("overallStatus");
            case "retestRequired" -> r.get("retestRequired");
            case "lastTestedAt" -> r.get("lastTestedAt");
            case "updatedAt" -> r.get("updatedAt");
            case "testedBy" -> r.get("testedBy");
            case "issueType" -> r.get("issueType");
            case "severity" -> rank(r.get("severity"), cb);
            case "priority" -> rank(r.get("priority"), cb);
            default -> throw BusinessException.badRequest("Unknown sort field: " + sortBy);
        };
        Expression<Object> emptyLast = cb.selectCase().when(cb.isNull(key), 1).otherwise(0);
        return List.of(cb.asc(emptyLast), ascending ? cb.asc(key) : cb.desc(key), cb.asc(tool.get("slug")));
    }

    private static Expression<Object> rank(Expression<String> level, CriteriaBuilder cb) {
        return cb.selectCase()
                .when(cb.equal(level, "LOW"), 1)
                .when(cb.equal(level, "MEDIUM"), 2)
                .when(cb.equal(level, "HIGH"), 3)
                .when(cb.equal(level, "CRITICAL"), 4)
                .otherwise(cb.nullLiteral(Integer.class));
    }

    /** Contains-match where "_" and "%" stand for themselves: both are ordinary characters in e-mail addresses. */
    private static String literal(String term) {
        String text = term.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + text + "%";
    }

    private static boolean has(String value) {
        return value != null && !value.isBlank();
    }

    private static Instant instant(String value, boolean endOfRange) {
        if (!has(value)) return null;
        try {
            if (value.length() == 10) {
                LocalDate day = LocalDate.parse(value);
                return (endOfRange ? day.plusDays(1) : day).atStartOfDay(ZONE).toInstant();
            }
            return Instant.parse(value);
        } catch (DateTimeParseException e) {
            throw BusinessException.badRequest("Dates must look like 2026-01-31");
        }
    }
}

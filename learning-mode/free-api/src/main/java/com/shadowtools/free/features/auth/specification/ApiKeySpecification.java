package com.shadowtools.free.features.auth.specification;

import com.shadowtools.free.features.auth.dto.filter.ApiKeyFilterRequest;
import com.shadowtools.free.features.auth.models.ApiKey;
import com.shadowtools.free.features.auth.models.ApiKeyState;
import com.shadowtools.free.shared.constant.TimeConstants;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

/** Builds the database filters for listing API keys. */
public final class ApiKeySpecification {

    /** A key with this much time left (or less) is reported as EXPIRING_SOON. */
    public static final long EXPIRING_SOON_MS = 3 * TimeConstants.DAY;

    private ApiKeySpecification() {}

    /** Keys of one owner that match the filter; {@code now} is epoch milliseconds. */
    public static Specification<ApiKey> forOwner(String owner, ApiKeyFilterRequest filter, long now) {
        return (root, query, cb) -> {
            List<Predicate> all = new ArrayList<>();
            all.add(cb.equal(root.get("ownerId"), owner));

            // Search the name and the description, ignoring case
            if (filter.getSearch() != null && !filter.getSearch().isBlank()) {
                String like = "%" + filter.getSearch().strip().toLowerCase() + "%";
                all.add(cb.or(cb.like(cb.lower(root.get("name")), like), cb.like(cb.lower(root.get("description")), like)));
            }

            // Status is partly stored and partly worked out from the expiry time
            if (filter.getStatus() != null) {
                all.add(statusPredicate(filter.getStatus(), root, cb, now));
            }

            query.orderBy(cb.asc(root.get("id")));

            return cb.and(all.toArray(new Predicate[0]));
        };
    }

    private static Predicate statusPredicate(
            String status, Root<ApiKey> root, CriteriaBuilder cb, long now) {
        var expires = root.<Long>get("expires");
        var state = root.<ApiKeyState>get("state");

        return switch (status) {
            case "EXPIRED" -> cb.lessThanOrEqualTo(expires, now);
            case "EXPIRING_SOON" -> cb.and(
                    cb.equal(state, ApiKeyState.ACTIVE),
                    cb.greaterThan(expires, now),
                    cb.lessThanOrEqualTo(expires, now + EXPIRING_SOON_MS));
            case "ACTIVE" -> cb.and(cb.equal(state, ApiKeyState.ACTIVE), cb.greaterThan(expires, now + EXPIRING_SOON_MS));
            default -> cb.and(cb.equal(state, ApiKeyState.valueOf(status)), cb.greaterThan(expires, now));
        };
    }
}

package com.movie.shared.pagination;

import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PageFilter;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * One-based API pagination. Every list is ordered by {@code createdAt} only (newest first unless
 * the caller asks for ASC), with the id as a stable tie-breaker.
 */
public final class PaginationUtils {
    /** The only sortable property. */
    public static final String SORT_FIELD = "createdAt";

    private static final String TIE_BREAKER = "id";

    private PaginationUtils() {}

    /** Page request for a filter: page number, page size and creation-date direction. */
    public static Pageable createPageable(PageFilter filter) {
        return createPageable(filter.getPageNo(), filter.getPageSize(), filter.getSortDirection());
    }

    /** Page request for a list with a fixed display order. */
    public static Pageable createPageable(PageCriteria filter, Sort order) {
        return PageRequest.of(
                filter.getPageNo() == null ? 0 : filter.getPageNo() - 1,
                filter.getPageSize() == null
                        ? PageCriteria.DEFAULT_PAGE_SIZE
                        : filter.getPageSize(),
                order);
    }

    /** Page request from raw values; null numbers fall back to the first default-sized page. */
    public static Pageable createPageable(Integer pageNo, Integer pageSize, String direction) {
        return PageRequest.of(
                pageNo == null ? 0 : pageNo - 1,
                pageSize == null ? PageCriteria.DEFAULT_PAGE_SIZE : pageSize,
                sort(direction));
    }

    /** {@code createdAt} in the given direction (anything but ASC means DESC). */
    public static Sort sort(String direction) {
        var order = "ASC".equalsIgnoreCase(direction) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return Sort.by(order, SORT_FIELD, TIE_BREAKER);
    }
}

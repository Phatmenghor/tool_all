package com.resourcestorage.shared.pagination;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Map;

/**
 * One-based API pagination and allow-listed sorting shared by every feature. Requested sort names
 * are translated through an allow-list, and the id is always appended so pages stay stable.
 */
public final class PaginationUtils {
    private static final int DEFAULT_PAGE_SIZE = 15;

    private PaginationUtils() {}

    /** Sort for unpaged lists. */
    public static Sort createSort(
            BasePaginationFilterRequest request,
            Map<String, String> allowed,
            String defaultField,
            String id) {
        String requested = request == null ? null : request.getSortBy();
        String field = requested == null ? defaultField : allowed.getOrDefault(requested, defaultField);
        boolean ascending = request != null && "ASC".equalsIgnoreCase(request.getSortDirection());
        Sort.Direction direction = ascending ? Sort.Direction.ASC : Sort.Direction.DESC;
        return field.equals(id) ? Sort.by(direction, field) : Sort.by(direction, field, id);
    }

    /** Page request for paged lists. */
    public static Pageable createPageable(
            BasePaginationFilterRequest request,
            Map<String, String> allowed,
            String defaultField,
            String id) {
        Integer pageNo = request == null ? null : request.getPageNo();
        Integer pageSize = request == null ? null : request.getPageSize();
        return PageRequest.of(
                pageNo == null || pageNo < 1 ? 0 : pageNo - 1,
                pageSize == null || pageSize < 1 ? DEFAULT_PAGE_SIZE : pageSize,
                createSort(request, allowed, defaultField, id));
    }
}

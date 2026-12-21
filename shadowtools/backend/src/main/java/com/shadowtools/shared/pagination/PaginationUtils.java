package com.shadowtools.shared.pagination;

import com.shadowtools.exception.BusinessException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/** Builds and validates Spring Data pagination requests. */
public final class PaginationUtils {

    private PaginationUtils() {}

    private static final int MAX_PAGE_SIZE = 100;
    private static final int DEFAULT_PAGE_SIZE = 15;
    private static final int DEFAULT_PAGE_NUMBER = 0;

    private static void validatePagination(int pageNo, int pageSize) {
        if (pageNo < 0) {
            throw BusinessException.badRequest("Page number must be greater than or equal to 0");
        }
        if (pageSize <= 0) {
            throw BusinessException.badRequest("Page size must be greater than 0");
        }
        if (pageSize > MAX_PAGE_SIZE) {
            throw BusinessException.badRequest("Page size cannot exceed " + MAX_PAGE_SIZE);
        }
    }

    /** Validates page bounds and builds the requested sort and page. */
    public static Pageable createPageable(
            Integer pageNo, Integer pageSize, String sortBy, String sortDirection) {
        int normalizedPageNo = (pageNo == null || pageNo <= 0) ? DEFAULT_PAGE_NUMBER : pageNo - 1;
        int normalizedPageSize = (pageSize == null) ? DEFAULT_PAGE_SIZE : pageSize;
        sortBy = (sortBy == null || sortBy.isEmpty()) ? "createdAt" : sortBy;

        validatePagination(normalizedPageNo, normalizedPageSize);

        Sort.Direction direction =
                "ASC".equalsIgnoreCase(sortDirection) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return PageRequest.of(normalizedPageNo, normalizedPageSize, Sort.by(direction, sortBy));
    }

    /**
     * Pageable whose sort field is checked against a whitelist. An unknown / blank sortBy (or one
     * that is not a real column) silently falls back to the endpoint's safe default instead of
     * failing the request.
     */
    public static Pageable createPageable(
            Integer pageNo,
            Integer pageSize,
            String sortBy,
            String sortDirection,
            Set<String> allowed,
            String defaultSort,
            String defaultDirection) {
        boolean ok = sortBy != null && allowed.contains(sortBy);
        return createPageable(
                pageNo, pageSize, ok ? sortBy : defaultSort, ok ? sortDirection : defaultDirection);
    }

    /**
     * Pageable straight from a filter DTO: page / size / sort taken from it, sort limited to {@code
     * allowed}.
     */
    public static Pageable createPageable(
            com.shadowtools.shared.dto.BaseFilterRequest f,
            Set<String> allowed,
            String defaultSort,
            String defaultDirection) {
        return createPageable(
                f.getPageNo(),
                f.getPageSize(),
                f.getSortBy(),
                f.getSortDirection(),
                allowed,
                defaultSort,
                defaultDirection);
    }
}

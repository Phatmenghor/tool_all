package com.movie.shared.pagination;

import com.movie.shared.dto.PageFilter;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Map;

/** One-based API pagination and allow-listed sort fields, with a default page size. */
public final class PaginationUtils {
    private PaginationUtils() {}

    public static Pageable createPageable(
            Integer pageNo,
            Integer pageSize,
            String sortBy,
            String sortDirection,
            Map<String, String> allowed,
            String defaultField,
            String id) {
        String field = sortBy == null ? defaultField : allowed.getOrDefault(sortBy, defaultField);
        var direction =
                "ASC".equalsIgnoreCase(sortDirection) ? Sort.Direction.ASC : Sort.Direction.DESC;
        var sort = field.equals(id) ? Sort.by(direction, field) : Sort.by(direction, field, id);
        return PageRequest.of(
                pageNo == null ? 0 : pageNo - 1,
                pageSize == null ? PageFilter.DEFAULT_PAGE_SIZE : pageSize,
                sort);
    }
}

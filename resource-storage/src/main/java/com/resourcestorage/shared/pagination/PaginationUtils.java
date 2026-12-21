package com.resourcestorage.shared.pagination;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** One-based API paging. Every list is sorted by createdAt DESC (id DESC keeps pages stable). */
public final class PaginationUtils {

    private static final int DEFAULT_PAGE_SIZE = 15;
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Direction.DESC, "createdAt", "id");

    private PaginationUtils() {}

    public static Pageable createPageable(BasePaginationFilterRequest request) {
        Integer pageNo = request == null ? null : request.getPageNo();
        Integer pageSize = request == null ? null : request.getPageSize();

        int page = pageNo == null || pageNo < 1 ? 0 : pageNo - 1;
        int size = pageSize == null || pageSize < 1 ? DEFAULT_PAGE_SIZE : pageSize;

        return PageRequest.of(page, size, DEFAULT_SORT);
    }
}

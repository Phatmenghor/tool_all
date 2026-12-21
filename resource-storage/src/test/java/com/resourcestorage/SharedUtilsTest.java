package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.features.storage.dto.request.ImageQueryRequest;
import com.resourcestorage.shared.constant.FileNames;
import com.resourcestorage.shared.enums.ImageSize;
import com.resourcestorage.shared.mapper.PaginationMapper;
import com.resourcestorage.shared.pagination.BasePaginationFilterRequest;
import com.resourcestorage.shared.pagination.PaginationUtils;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.util.List;

class SharedUtilsTest {

    @Test
    void pagingDefaultsToFirstPageOfFifteen() {
        var pageable = PaginationUtils.createPageable(null);

        assertEquals(0, pageable.getPageNumber());
        assertEquals(15, pageable.getPageSize());
    }

    @Test
    void pagingConvertsOneBasedPageNumbers() {
        var request = BasePaginationFilterRequest.builder().pageNo(3).pageSize(20).build();

        var pageable = PaginationUtils.createPageable(request);

        assertEquals(2, pageable.getPageNumber());
        assertEquals(20, pageable.getPageSize());
    }

    @Test
    void pagingFallsBackOnInvalidValues() {
        var request = BasePaginationFilterRequest.builder().pageNo(0).pageSize(-5).build();

        var pageable = PaginationUtils.createPageable(request);

        assertEquals(0, pageable.getPageNumber());
        assertEquals(15, pageable.getPageSize());
    }

    @Test
    void listsAreAlwaysNewestFirstAndStable() {
        var sort = PaginationUtils.createPageable(null).getSort();

        assertEquals(Sort.Direction.DESC, sort.getOrderFor("createdAt").getDirection());
        assertEquals(Sort.Direction.DESC, sort.getOrderFor("id").getDirection());
    }

    @Test
    void paginationResponseIsOneBased() {
        var page = new PageImpl<>(List.of("a", "b"), PageRequest.of(1, 2), 5);

        var response = new PaginationMapper().toPaginationResponse(page);

        assertEquals(List.of("a", "b"), response.getContent());
        assertEquals(2, response.getPageNo());
        assertEquals(2, response.getPageSize());
        assertEquals(5, response.getTotalElements());
        assertEquals(3, response.getTotalPages());
        assertTrue(response.isHasNext());
        assertTrue(response.isHasPrevious());
        assertFalse(response.isFirst());
        assertFalse(response.isLast());
    }

    @ParameterizedTest
    @ValueSource(strings = {"movie", "a", "my-shop-2", "a23456789012345678901234567890-1"})
    void acceptsValidProjectCodes(String code) {
        assertTrue(code.matches(FileNames.PROJECT_CODE), code);
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "",
                "1shop",
                "-shop",
                "Shop",
                "my_shop",
                "a b",
                "../x",
                "a2345678901234567890123456789012x"
            })
    void rejectsInvalidProjectCodes(String code) {
        assertFalse(code.matches(FileNames.PROJECT_CODE), code);
    }

    @Test
    void reservesFolderNamesUsedByTheStorageLayout() {
        assertTrue(FileNames.reservedProjectCode("images"));
        assertTrue(FileNames.reservedProjectCode("metadata"));
        assertFalse(FileNames.reservedProjectCode("movie"));
    }

    @ParameterizedTest
    @CsvSource(
            value = {
                "sm,SMALL",
                "small,SMALL",
                "o,ORIGINAL",
                "original,ORIGINAL",
                "md,MEDIUM",
                "medium,MEDIUM",
                "large,MEDIUM",
                "NULL,MEDIUM"
            },
            nullValues = "NULL")
    void mapsTheSizeQueryParameter(String query, ImageSize expected) {
        assertEquals(expected, new ImageQueryRequest(query).requestedSize());
    }

    @Test
    void sizeCodesMatchTheLinkFormat() {
        assertEquals("sm", ImageSize.SMALL.code());
        assertEquals("md", ImageSize.MEDIUM.code());
        assertEquals("o", ImageSize.ORIGINAL.code());
    }
}

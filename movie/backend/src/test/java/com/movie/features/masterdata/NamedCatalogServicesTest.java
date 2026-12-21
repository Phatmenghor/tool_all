package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.repository.CategoryRepository;
import com.movie.features.masterdata.repository.MovieGroupRepository;
import com.movie.features.masterdata.repository.MovieTypeRepository;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.impl.CategoryServiceImpl;
import com.movie.features.masterdata.service.impl.MovieGroupServiceImpl;
import com.movie.features.masterdata.service.impl.MovieTypeServiceImpl;
import com.movie.features.middleware.media.service.MediaReferences;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.support.Fake;

import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

/** Category, movie type and movie group services: lookup, save, soft delete, image clean-up. */
class NamedCatalogServicesTest {
    private static final String IMAGE = "/media/movie/2026-12/22222222-2222-2222-2222-222222222222";
    private static final CatalogMapper MAPPER = Mappers.getMapper(CatalogMapper.class);

    private final List<String> deletedImages = new ArrayList<>();
    private final MediaReferences media =
            Fake.of(MediaReferences.class)
                    .on(
                            "asset",
                            args ->
                                    args[0] == null || ((String) args[0]).isBlank()
                                            ? null
                                            : args[0])
                    .on("deleteReplacedPath", args -> deletedImages.add(args[0] + "->" + args[1]))
                    .build();

    // ----- categories -----

    private final AtomicReference<Category> category = new AtomicReference<>();
    private final CategoryRepository categories =
            Fake.of(CategoryRepository.class)
                    .on(
                            "findByCategoryIdAndIsDeletedFalse",
                            args ->
                                    Optional.ofNullable(category.get())
                                            .filter(c -> c.getCategoryId().equals(args[0])))
                    .on(
                            "saveAndFlush",
                            args -> {
                                var saved = (Category) args[0];
                                if (saved.getCategoryId() == null) saved.setCategoryId(1L);
                                category.set(saved);
                                return saved;
                            })
                    .on(
                            "findAll",
                            args ->
                                    args[1] instanceof Pageable
                                            ? new PageImpl<>(
                                                    List.of(existingCategory()),
                                                    (Pageable) args[1],
                                                    1)
                                            : List.of(existingCategory()))
                    .build();

    private static Category existingCategory() {
        var record = new Category();
        record.setCategoryId(1L);
        record.setName("Action");
        record.setImageUrl(IMAGE);
        return record;
    }

    private CategoryService categoryService() {
        return new CategoryServiceImpl(categories, MAPPER, new PaginationMapper(), media);
    }

    @Test
    void createCategorySavesAndReturnsTheRecord() {
        var request = new CategoryRequest();
        request.setName("Action");
        request.setName_km("សកម្មភាព");
        request.setSort_order(4);
        request.setStatus(EntityStatus.INACTIVE);
        request.setImage_url(IMAGE);

        var created = categoryService().create(request);

        assertEquals(1L, created.getId());
        assertEquals("Action", created.getName());
        assertEquals("សកម្មភាព", created.getName_km());
        assertEquals(4, created.getSort_order());
        assertEquals("INACTIVE", created.getStatus());
        assertEquals(IMAGE, created.getImage_url());
    }

    @Test
    void createCategoryKeepsDefaultsWhenOptionalFieldsAreMissing() {
        var request = new CategoryRequest();
        request.setName("Drama");

        var created = categoryService().create(request);

        assertEquals("ACTIVE", created.getStatus());
        assertEquals(0, created.getSort_order());
        assertNull(created.getImage_url());
    }

    @Test
    void updateCategoryReplacesTheImageAndCleansUpTheOldOne() {
        category.set(existingCategory());
        var request = new CategoryRequest();
        request.setName("Action 2");
        request.setImage_url("/media/movie/2026-12/33333333-3333-3333-3333-333333333333");

        var updated = categoryService().update(1L, request);

        assertEquals("Action 2", updated.getName());
        assertEquals(
                List.of(IMAGE + "->/media/movie/2026-12/33333333-3333-3333-3333-333333333333"),
                deletedImages);
    }

    @Test
    void updateCategoryWithoutAnImageFieldKeepsTheImage() {
        category.set(existingCategory());
        var request = new CategoryRequest();
        request.setName("Renamed");

        assertEquals(IMAGE, categoryService().update(1L, request).getImage_url());
        assertTrue(deletedImages.isEmpty());
    }

    @Test
    void anImageUrlOver255CharactersIsRejected() {
        var request = new CategoryRequest();
        request.setName("Action");
        request.setImage_url("/" + "x".repeat(260));

        var error =
                assertThrows(
                        ResponseStatusException.class, () -> categoryService().create(request));

        assertEquals(400, error.getStatusCode().value());
    }

    @Test
    void missingCategoriesAreNotFound() {
        for (var call :
                List.<Runnable>of(
                        () -> categoryService().get(9),
                        () -> categoryService().update(9, new CategoryRequest()),
                        () -> categoryService().delete(9))) {
            assertEquals(
                    404,
                    assertThrows(ResponseStatusException.class, call::run).getStatusCode().value());
        }
    }

    @Test
    void deleteCategorySoftDeletesAndRemovesItsImage() {
        category.set(existingCategory());

        var deleted = categoryService().delete(1L);

        assertEquals(1L, deleted.getId());
        assertTrue(category.get().getIsDeleted());
        assertEquals(List.of(IMAGE + "->null"), deletedImages);
    }

    @Test
    void categorySearchAndPublishedListMapRecords() {
        var page = categoryService().search(new CatalogFilter());
        var published = categoryService().published(new PageCriteria()).getContent();

        assertEquals(1, page.getContent().size());
        assertEquals(1L, page.getTotalElements());
        assertEquals(1, page.getPageNo());
        assertEquals("Action", published.getFirst().getName());
    }

    // ----- movie types -----

    private final AtomicReference<MovieType> type = new AtomicReference<>();
    private final MovieTypeRepository types =
            Fake.of(MovieTypeRepository.class)
                    .on(
                            "findByMovieTypeIdAndIsDeletedFalse",
                            args -> Optional.ofNullable(type.get()))
                    .on(
                            "saveAndFlush",
                            args -> {
                                var saved = (MovieType) args[0];
                                saved.setMovieTypeId(2L);
                                type.set(saved);
                                return saved;
                            })
                    .on(
                            "findAll",
                            args ->
                                    args[1] instanceof Pageable
                                            ? new PageImpl<>(
                                                    List.of(new MovieType()), (Pageable) args[1], 1)
                                            : List.of(new MovieType()))
                    .build();

    @Test
    void movieTypeLifecycle() {
        var service = new MovieTypeServiceImpl(types, MAPPER, new PaginationMapper());
        var request = new MovieTypeRequest();
        request.setName("Film");
        request.setStatus(EntityStatus.INACTIVE);

        var created = service.create(request);
        assertEquals("Film", created.getName());
        assertEquals("INACTIVE", created.getStatus());

        request.setName("Series");
        assertEquals("Series", service.update(2L, request).getName());
        assertEquals("Series", service.get(2L).getName());
        assertEquals(1, service.search(new CatalogFilter()).getContent().size());
        assertEquals(1, service.published(new PageCriteria()).getContent().size());
        assertEquals(2L, service.delete(2L).getId());
        assertNotNull(type.get().getDeletedAt());
    }

    @Test
    void missingMovieTypeIsNotFound() {
        var empty =
                Fake.of(MovieTypeRepository.class)
                        .returns("findByMovieTypeIdAndIsDeletedFalse", Optional.empty())
                        .build();
        var service = new MovieTypeServiceImpl(empty, MAPPER, new PaginationMapper());

        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.get(1))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.delete(1))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(
                                ResponseStatusException.class,
                                () -> service.update(1, new MovieTypeRequest()))
                        .getStatusCode()
                        .value());
    }

    // ----- movie groups -----

    private final AtomicReference<MovieGroup> group = new AtomicReference<>();
    private final MovieGroupRepository groups =
            Fake.of(MovieGroupRepository.class)
                    .on(
                            "findByMovieGroupIdAndIsDeletedFalse",
                            args -> Optional.ofNullable(group.get()))
                    .on(
                            "saveAndFlush",
                            args -> {
                                var saved = (MovieGroup) args[0];
                                saved.setMovieGroupId(3L);
                                group.set(saved);
                                return saved;
                            })
                    .on(
                            "findAll",
                            args ->
                                    args[1] instanceof Pageable
                                            ? new PageImpl<>(
                                                    List.of(new MovieGroup()),
                                                    (Pageable) args[1],
                                                    1)
                                            : List.of(new MovieGroup()))
                    .build();

    @Test
    void movieGroupLifecycle() {
        var service = new MovieGroupServiceImpl(groups, MAPPER, new PaginationMapper());
        var request = new MovieGroupRequest();
        request.setName("Featured");
        request.setSort_order(2);

        assertEquals("Featured", service.create(request).getName());
        assertEquals(2, service.get(3L).getSort_order());
        assertEquals("Featured", service.update(3L, request).getName());
        assertEquals(1, service.search(new CatalogFilter()).getContent().size());
        assertEquals(1, service.published(new PageCriteria()).getContent().size());
        assertEquals(3L, service.delete(3L).getId());
        assertTrue(group.get().getIsDeleted());
    }

    @Test
    void missingMovieGroupIsNotFound() {
        var empty =
                Fake.of(MovieGroupRepository.class)
                        .returns("findByMovieGroupIdAndIsDeletedFalse", Optional.empty())
                        .build();
        var service = new MovieGroupServiceImpl(empty, MAPPER, new PaginationMapper());

        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.get(1))
                        .getStatusCode()
                        .value());
    }
}

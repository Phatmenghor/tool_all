package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieQuery;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.repository.CatalogRepository;
import com.movie.features.masterdata.repository.CategoryRepository;
import com.movie.features.masterdata.repository.MovieGroupRepository;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.masterdata.repository.MovieTypeRepository;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.features.masterdata.service.impl.CatalogServiceImpl;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.support.Fake;
import com.movie.support.Props;

import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Movie service rules, the catalog read repository, the public service and its Redis cache. */
class CatalogServicesTest {
    private static final CatalogMapper MAPPER = Mappers.getMapper(CatalogMapper.class);

    private final Map<Long, Movie> stored = new HashMap<>();
    private final List<Pageable> pages = new ArrayList<>();
    private final MovieRepository movies =
            Fake.of(MovieRepository.class)
                    .on(
                            "findByCatalogIdAndIsDeletedFalse",
                            args ->
                                    Optional.ofNullable(stored.get(args[0]))
                                            .filter(m -> !m.getIsDeleted()))
                    .on(
                            "saveAndFlush",
                            args -> {
                                var movie = (Movie) args[0];
                                if (movie.getCatalogId() == null)
                                    movie.setCatalogId(stored.size() + 1L);
                                movie.setId(UUID.randomUUID());
                                stored.put(movie.getCatalogId(), movie);
                                return movie;
                            })
                    .on(
                            "findBy",
                            args -> {
                                @SuppressWarnings("unchecked")
                                var callback =
                                        (java.util.function.Function<
                                                        org.springframework.data.jpa.repository
                                                                        .JpaSpecificationExecutor
                                                                        .SpecificationFluentQuery<
                                                                Movie>,
                                                        ?>)
                                                args[1];
                                var query =
                                        Fake.of(
                                                        org.springframework.data.jpa.repository
                                                                .JpaSpecificationExecutor
                                                                .SpecificationFluentQuery.class)
                                                .on(
                                                        "slice",
                                                        sliceArgs -> {
                                                            var page = (Pageable) sliceArgs[0];
                                                            pages.add(page);
                                                            return new org.springframework.data
                                                                    .domain.SliceImpl<>(
                                                                    List.copyOf(stored.values()),
                                                                    page,
                                                                    false);
                                                        })
                                                .build();
                                return callback.apply(query);
                            })
                    .on(
                            "findAll",
                            args -> {
                                pages.add((Pageable) args[1]);
                                return (Page<Movie>)
                                        new PageImpl<>(
                                                List.copyOf(stored.values()),
                                                (Pageable) args[1],
                                                stored.size());
                            })
                    .build();

    private static Category category(long id) {
        var category = new Category();
        category.setCatalogId(id);
        category.setName("Cat" + id);
        return category;
    }

    private CatalogServiceImpl service(boolean withAssociations) {
        var categories =
                Fake.of(CategoryRepository.class)
                        .on(
                                "findByCatalogIdAndIsDeletedFalse",
                                args ->
                                        withAssociations && (Long) args[0] == 10L
                                                ? Optional.of(category(10))
                                                : Optional.empty())
                        .build();
        var types =
                Fake.of(MovieTypeRepository.class)
                        .on(
                                "findByCatalogIdAndIsDeletedFalse",
                                args -> {
                                    if (!withAssociations || (Long) args[0] != 20L)
                                        return Optional.empty();
                                    var type = new MovieType();
                                    type.setCatalogId(20L);
                                    return Optional.of(type);
                                })
                        .build();
        var groups =
                Fake.of(MovieGroupRepository.class)
                        .on(
                                "findByCatalogIdAndIsDeletedFalse",
                                args -> {
                                    if (!withAssociations || (Long) args[0] != 30L)
                                        return Optional.empty();
                                    var group = new MovieGroup();
                                    group.setCatalogId(30L);
                                    return Optional.of(group);
                                })
                        .build();
        return new CatalogServiceImpl(
                new CategoryService(categories, MAPPER, null, null),
                new MovieTypeService(types, MAPPER, null),
                new MovieGroupService(groups, MAPPER, null),
                new CatalogRepository(movies, MAPPER, Props.catalog()),
                MAPPER,
                new PaginationMapper(),
                Props.catalog());
    }

    private static MovieRequest request(String json) throws Exception {
        return new ObjectMapper().readValue(json, MovieRequest.class);
    }

    @Test
    void movieIsCreatedWithItsAssociations() throws Exception {
        var created =
                service(true)
                        .createMovie(
                                request(
                                        "{\"title\":\"  Dune"
                                            + " \",\"rating\":8,\"category_id\":10,\"movie_type_id\":20,\"group_id\":30}"));

        assertEquals("Dune", created.getTitle().strip());
        assertEquals(10L, created.getCategory_id());
        assertEquals("Cat10", created.getCategory());
        assertEquals(20L, created.getMovie_type_id());
        assertEquals(30L, created.getGroup_id());
    }

    @Test
    void unknownAssociationsAreBadRequests() throws Exception {
        var service = service(false);
        for (String json :
                List.of(
                        "{\"title\":\"A\",\"rating\":1,\"category_id\":99}",
                        "{\"title\":\"A\",\"rating\":1,\"movie_type_id\":99}",
                        "{\"title\":\"A\",\"rating\":1,\"group_id\":99}")) {
            var error =
                    assertThrows(
                            ResponseStatusException.class,
                            () -> service.createMovie(request(json)));
            assertEquals(400, error.getStatusCode().value(), json);
        }
    }

    @Test
    void ratingAndTitleAreChecked() throws Exception {
        var service = service(false);

        for (String json :
                List.of(
                        "{\"title\":\"A\"}",
                        "{\"title\":\"A\",\"rating\":-1}",
                        "{\"title\":\"A\",\"rating\":11}",
                        "{\"title\":\"  \",\"rating\":5}",
                        "{\"title\":\"" + "t".repeat(201) + "\",\"rating\":5}")) {
            assertEquals(
                    400,
                    assertThrows(
                                    ResponseStatusException.class,
                                    () -> service.createMovie(request(json)))
                            .getStatusCode()
                            .value(),
                    json);
        }
        assertEquals(
                new BigDecimal("0"),
                service.createMovie(request("{\"title\":\"A\",\"rating\":0}")).getRating());
        assertEquals(
                new BigDecimal("10"),
                service.createMovie(request("{\"title\":\"B\",\"rating\":10}")).getRating());
    }

    @Test
    void updateKeepsAnUnchangedAssociationAndMissingMoviesAreNotFound() throws Exception {
        var service = service(true);
        var created =
                service.createMovie(request("{\"title\":\"A\",\"rating\":1,\"category_id\":10}"));

        var updated =
                service.updateMovie(
                        created.getId(),
                        request("{\"title\":\"B\",\"rating\":2,\"category_id\":10}"));

        assertEquals("B", updated.getTitle());
        assertEquals(10L, updated.getCategory_id());
        assertEquals(
                404,
                assertThrows(
                                ResponseStatusException.class,
                                () ->
                                        service.updateMovie(
                                                99, request("{\"title\":\"B\",\"rating\":2}")))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.deleteMovie(99))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.getMovie(99))
                        .getStatusCode()
                        .value());
    }

    @Test
    void getAndSearchMoviesUseTheReadRepository() throws Exception {
        var service = service(false);
        var created = service.createMovie(request("{\"title\":\"A\",\"rating\":1}"));

        assertEquals("A", service.getMovie(created.getId()).getTitle());
        var filter = new MovieFilter();
        filter.setPageSize(5);
        var page = service.searchMovies(filter);
        assertEquals(1, page.getContent().size());
        assertEquals(5, page.getPageSize());
        assertEquals(1, page.getPageNo());
    }

    // ----- read repository -----

    @Test
    void publicMoviePagesAreAlways24LongAndNewestFirst() {
        var repository = new CatalogRepository(movies, MAPPER, Props.catalog());

        repository.movies(new MovieQuery(null, null, null, null, 2));
        repository.movies(new MovieQuery("dune", 1L, null, null, 0));

        assertEquals(24, pages.get(0).getPageSize());
        assertEquals(2, pages.get(0).getPageNumber());
        assertEquals("createdAt: DESC,id: DESC", pages.get(0).getSort().toString());
        assertEquals("createdAt: DESC,id: DESC", pages.get(1).getSort().toString());
    }

    @Test
    void homeBuildsFourSections() {
        var home = service(false).home(null, null, null);

        assertEquals(List.of(6, 8, 8, 8), pages.stream().map(Pageable::getPageSize).toList());
        assertEquals(0, home.getFeatured().size());
    }

    // ----- public catalog -----

    @Test
    void publicReadsUseTheRepositories() {
        var repository = new CatalogRepository(movies, MAPPER, Props.catalog());
        var categories =
                new CategoryService(
                        Fake.of(CategoryRepository.class)
                                .returns("findAll", List.of(category(1)))
                                .build(),
                        MAPPER,
                        null,
                        null);
        var types =
                new MovieTypeService(
                        Fake.of(MovieTypeRepository.class).returns("findAll", List.of()).build(),
                        MAPPER,
                        null);
        var groups =
                new MovieGroupService(
                        Fake.of(MovieGroupRepository.class).returns("findAll", List.of()).build(),
                        MAPPER,
                        null);
        var service =
                new CatalogServiceImpl(
                        categories,
                        types,
                        groups,
                        repository,
                        MAPPER,
                        new PaginationMapper(),
                        Props.catalog());

        service.movies(new MovieQuery(null, null, null, null, null));
        service.movies(new MovieQuery("x", null, null, null, null));
        service.home(null, null, null);
        service.home(1L, null, null);
        assertEquals(1, service.categories().size());
        service.movieTypes();
        service.groups();
    }

    @Test
    void aMissingPublicMovieIsNotFound() {
        var service = service(false);

        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.getMovie(5))
                        .getStatusCode()
                        .value());
    }
}

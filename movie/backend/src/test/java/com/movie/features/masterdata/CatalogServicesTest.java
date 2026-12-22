package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieHomeFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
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
import com.movie.features.masterdata.service.MovieService;
import com.movie.features.masterdata.service.impl.CategoryServiceImpl;
import com.movie.features.masterdata.service.impl.MovieGroupServiceImpl;
import com.movie.features.masterdata.service.impl.MovieServiceImpl;
import com.movie.features.masterdata.service.impl.MovieTypeServiceImpl;
import com.movie.features.middleware.files.service.FileService;
import com.movie.shared.dto.PageCriteria;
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

/** Movie service rules, thumbnail & video mapping, catalog read repository, and public catalog. */
class CatalogServicesTest {
    private static final CatalogMapper MAPPER = Mappers.getMapper(CatalogMapper.class);
    private static final UUID CAT_ID = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID TYPE_ID = UUID.fromString("20000000-0000-0000-0000-000000000002");
    private static final UUID GROUP_ID = UUID.fromString("30000000-0000-0000-0000-000000000003");
    private static final UUID MISSING_ID = UUID.fromString("99999999-9999-9999-9999-999999999999");

    private final Map<UUID, Movie> stored = new HashMap<>();
    private final List<Pageable> pages = new ArrayList<>();
    private final List<String> retiredImages = new ArrayList<>();
    private final FileService files =
            Fake.of(FileService.class)
                    .on(
                            "asset",
                            args ->
                                    args[0] == null || ((String) args[0]).isBlank()
                                            ? null
                                            : args[0])
                    .on("deleteReplacedPath", args -> retiredImages.add(args[0] + "->" + args[1]))
                    .build();
    private final MovieRepository movies =
            Fake.of(MovieRepository.class)
                    .on(
                            "findByIdAndIsDeletedFalse",
                            args ->
                                    Optional.ofNullable(stored.get(args[0]))
                                            .filter(m -> !m.getIsDeleted()))
                    .on(
                            "saveAndFlush",
                            args -> {
                                var movie = (Movie) args[0];
                                if (movie.getId() == null) movie.setId(UUID.randomUUID());
                                stored.put(movie.getId(), movie);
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

    private static Category category(UUID id) {
        var category = new Category();
        category.setId(id);
        category.setName("Action");
        return category;
    }

    private MovieService service(boolean withAssociations) {
        var categories =
                Fake.of(CategoryRepository.class)
                        .on(
                                "findByIdAndIsDeletedFalse",
                                args ->
                                        withAssociations && CAT_ID.equals(args[0])
                                                ? Optional.of(category(CAT_ID))
                                                : Optional.empty())
                        .build();
        var types =
                Fake.of(MovieTypeRepository.class)
                        .on(
                                "findByIdAndIsDeletedFalse",
                                args -> {
                                    if (!withAssociations || !TYPE_ID.equals(args[0]))
                                        return Optional.empty();
                                    var type = new MovieType();
                                    type.setId(TYPE_ID);
                                    return Optional.of(type);
                                })
                        .build();
        var groups =
                Fake.of(MovieGroupRepository.class)
                        .on(
                                "findByIdAndIsDeletedFalse",
                                args -> {
                                    if (!withAssociations || !GROUP_ID.equals(args[0]))
                                        return Optional.empty();
                                    var group = new MovieGroup();
                                    group.setId(GROUP_ID);
                                    return Optional.of(group);
                                })
                        .build();
        return new MovieServiceImpl(
                new CategoryServiceImpl(categories, MAPPER, null, null),
                new MovieTypeServiceImpl(types, MAPPER, null),
                new MovieGroupServiceImpl(groups, MAPPER, null),
                new CatalogRepository(movies, MAPPER, Props.catalog(), null),
                MAPPER,
                new PaginationMapper(),
                files,
                null);
    }

    private static MovieRequest request(String json) throws Exception {
        return new ObjectMapper().readValue(json, MovieRequest.class);
    }

    @Test
    void movieIsCreatedWithAssociationsThumbnailAndVideoLink() throws Exception {
        String thumb = "/media/movie/2026-12/00000000-0000-0000-0000-000000000001";
        var created =
                service(true)
                        .createMovie(
                                request(
                                        """
                                        {
                                          "title": "  Dune ",
                                          "rating": 8.5,
                                          "thumbnail_url": "%s",
                                          "provider": "DAILYMOTION",
                                          "video_url": "https://dai.ly/x8abcde",
                                          "duration_seconds": 7200,
                                          "category_id": "%s",
                                          "movie_type_id": "%s",
                                          "group_id": "%s"
                                        }
                                        """
                                                .formatted(thumb, CAT_ID, TYPE_ID, GROUP_ID)));

        assertEquals("Dune", created.getTitle().strip());
        assertEquals(CAT_ID, created.getCategory_id());
        assertEquals("Action", created.getCategory());
        assertEquals(TYPE_ID, created.getMovie_type_id());
        assertEquals(GROUP_ID, created.getGroup_id());
        assertEquals(thumb, created.getThumbnail_url());
        assertEquals("DAILYMOTION", created.getProvider());
        assertEquals("https://www.dailymotion.com/video/x8abcde", created.getVideo_url());
        assertEquals("https://www.dailymotion.com/embed/video/x8abcde", created.getEmbed_url());
        assertEquals("x8abcde", created.getExternal_video_id());
        assertEquals(7200, created.getDuration_seconds());
    }

    @Test
    void unknownAssociationsAndInvalidVideoLinksAreBadRequests() throws Exception {
        var service = service(false);
        for (String json :
                List.of(
                        "{\"title\":\"A\",\"rating\":1,\"category_id\":\"" + MISSING_ID + "\"}",
                        "{\"title\":\"A\",\"rating\":1,\"movie_type_id\":\"" + MISSING_ID + "\"}",
                        "{\"title\":\"A\",\"rating\":1,\"group_id\":\"" + MISSING_ID + "\"}",
                        "{\"title\":\"A\",\"rating\":1,\"provider\":\"DAILYMOTION\",\"video_url\":\"not-valid\"}",
                        "{\"title\":\"A\",\"rating\":1,\"video_url\":\"x8abcde\"}")) {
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
    void updateKeepsUnchangedFieldsClearsVideoAndCleansReplacedThumbnail() throws Exception {
        var service = service(true);
        String thumb1 = "/media/movie/2026-12/00000000-0000-0000-0000-000000000001";
        String thumb2 = "/media/movie/2026-12/00000000-0000-0000-0000-000000000002";
        var created =
                service.createMovie(
                        request(
                                "{\"title\":\"A\",\"rating\":1,\"thumbnail_url\":\""
                                        + thumb1
                                        + "\",\"provider\":\"DAILYMOTION\",\"video_url\":\"x8abcde\",\"category_id\":\""
                                        + CAT_ID
                                        + "\"}"));

        var updated =
                service.updateMovie(
                        created.getId(),
                        request(
                                "{\"title\":\"B\",\"rating\":2,\"thumbnail_url\":\""
                                        + thumb2
                                        + "\",\"video_url\":\"\",\"category_id\":\""
                                        + CAT_ID
                                        + "\"}"));

        assertEquals("B", updated.getTitle());
        assertEquals(CAT_ID, updated.getCategory_id());
        assertEquals(thumb2, updated.getThumbnail_url());
        assertNull(updated.getVideo_url());
        assertNull(updated.getEmbed_url());
        assertTrue(retiredImages.contains(thumb1 + "->" + thumb2));

        assertEquals(
                404,
                assertThrows(
                                ResponseStatusException.class,
                                () ->
                                        service.updateMovie(
                                                MISSING_ID,
                                                request("{\"title\":\"B\",\"rating\":2}")))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.deleteMovie(MISSING_ID))
                        .getStatusCode()
                        .value());
        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.getMovie(MISSING_ID))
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
    void publicMoviePagesUseConfiguredDefaultAndRequestedSize() {
        var repository = new CatalogRepository(movies, MAPPER, Props.catalog(), null);

        var defaultSize = new PublicMovieFilter();
        defaultSize.setPageNo(3);
        repository.movies(defaultSize);
        var requestedSize = new PublicMovieFilter();
        requestedSize.setSearch("dune");
        requestedSize.setCategoryId(CAT_ID);
        requestedSize.setPageSize(10);
        repository.movies(requestedSize);

        assertEquals(24, pages.get(0).getPageSize());
        assertEquals(2, pages.get(0).getPageNumber());
        assertEquals(10, pages.get(1).getPageSize());
        assertEquals("createdAt: DESC,id: DESC", pages.get(0).getSort().toString());
        assertEquals("createdAt: DESC,id: DESC", pages.get(1).getSort().toString());
    }

    @Test
    void homeBuildsFourSections() {
        var home = service(false).home(new MovieHomeFilter());

        assertEquals(List.of(6, 8, 8, 8), pages.stream().map(Pageable::getPageSize).toList());
        assertEquals(0, home.getFeatured().size());
    }

    @Test
    void publicReadsUseTheRepositories() {
        var categories =
                new CategoryServiceImpl(
                        Fake.of(CategoryRepository.class)
                                .returns("findAll", new PageImpl<>(List.of(category(CAT_ID))))
                                .build(),
                        MAPPER,
                        new PaginationMapper(),
                        null);
        var types =
                new MovieTypeServiceImpl(
                        Fake.of(MovieTypeRepository.class).returns("findAll", Page.empty()).build(),
                        MAPPER,
                        new PaginationMapper());
        var groups =
                new MovieGroupServiceImpl(
                        Fake.of(MovieGroupRepository.class)
                                .returns("findAll", Page.empty())
                                .build(),
                        MAPPER,
                        new PaginationMapper());
        var service = service(false);

        service.movies(new PublicMovieFilter());
        var filter = new MovieHomeFilter();
        filter.setCategoryId(CAT_ID);
        service.home(filter);
        assertEquals(1, categories.published(new PageCriteria()).getContent().size());
        assertEquals(List.of(), types.published(new PageCriteria()).getContent());
        assertEquals(List.of(), groups.published(new PageCriteria()).getContent());
    }

    @Test
    void aMissingPublicMovieIsNotFound() {
        var service = service(false);

        assertEquals(
                404,
                assertThrows(ResponseStatusException.class, () -> service.getMovie(MISSING_ID))
                        .getStatusCode()
                        .value());
    }
}

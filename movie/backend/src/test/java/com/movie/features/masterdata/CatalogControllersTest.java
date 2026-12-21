package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.features.masterdata.controller.AdminCategoryController;
import com.movie.features.masterdata.controller.AdminGroupController;
import com.movie.features.masterdata.controller.AdminMovieController;
import com.movie.features.masterdata.controller.AdminMovieTypeController;
import com.movie.features.masterdata.controller.PublicCatalog;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.filter.MovieQuery;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.service.CatalogService;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.features.masterdata.service.PublicCatalogService;
import com.movie.shared.dto.PaginationResponse;
import com.movie.support.Fake;
import com.movie.support.Mvc;
import com.movie.support.TestData;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

/** Admin catalog endpoints (categories, groups, movie types, movies) and the public catalog. */
class CatalogControllersTest {
    private static final String ID = "/5";
    private static final CategoryResponse CATEGORY = TestData.category();
    private static final MovieTypeResponse TYPE =
            new MovieTypeResponse(
                    2,
                    TestData.ID,
                    "Film",
                    "ភាពយន្ត",
                    null,
                    1,
                    "ACTIVE",
                    LocalDateTime.MIN,
                    LocalDateTime.MIN);
    private static final MovieGroupResponse GROUP =
            new MovieGroupResponse(
                    4,
                    TestData.ID,
                    "Featured",
                    null,
                    null,
                    1,
                    "ACTIVE",
                    LocalDateTime.MIN,
                    LocalDateTime.MIN);

    private static <T> PaginationResponse<T> page(T item) {
        return PaginationResponse.<T>builder()
                .content(List.of(item))
                .pageNo(1)
                .pageSize(15)
                .totalElements(1)
                .totalPages(1)
                .first(true)
                .last(true)
                .build();
    }

    private static ResponseStatusException notFound() {
        return com.movie.exception.ApiException.notFound("Record not found");
    }

    // ----- categories -----

    private static CategoryService categories(boolean missing) {
        return new CategoryService(null, null, null, null) {
            @Override
            public CategoryResponse get(long id) {
                if (missing) throw notFound();
                return CATEGORY;
            }

            @Override
            public PaginationResponse<CategoryResponse> search(CatalogFilter filter) {
                return page(CATEGORY);
            }

            @Override
            public CategoryResponse create(CategoryRequest request) {
                return CATEGORY;
            }

            @Override
            public CategoryResponse update(long id, CategoryRequest request) {
                return CATEGORY;
            }

            @Override
            public CategoryResponse delete(long id) {
                if (missing) throw notFound();
                return CATEGORY;
            }
        };
    }

    @Test
    void categoryEndpoints() throws Exception {
        var mvc = Mvc.of(new AdminCategoryController(categories(false)));
        var base = "/api/v1/admin/categories";

        assertEquals(200, mvc.perform(get(base + ID)).andReturn().getResponse().getStatus());
        var search =
                mvc.perform(Mvc.json(post(base + "/all"), "{\"locale\":\"km\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(1, Mvc.body(search).path("data").path("content").size());
        var created =
                mvc.perform(Mvc.json(post(base), "{\"name\":\"Action\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(201, created.getStatus());
        assertEquals(
                200,
                mvc.perform(
                                Mvc.json(
                                        put(base + ID),
                                        "{\"name\":\"Action\",\"status\":\"INACTIVE\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(200, mvc.perform(delete(base + ID)).andReturn().getResponse().getStatus());
    }

    @Test
    void categoryValidationAndNotFound() throws Exception {
        var mvc = Mvc.of(new AdminCategoryController(categories(true)));
        var base = "/api/v1/admin/categories";

        var invalid =
                mvc.perform(
                                Mvc.json(
                                        post(base),
                                        "{\"name\":\"\",\"status\":\"ACTIVE\",\"image_url\":\""
                                                + "x".repeat(256)
                                                + "\"}"))
                        .andReturn()
                        .getResponse();
        var fields = Mvc.body(invalid).path("data").path("fields");
        assertEquals(400, invalid.getStatus());
        assertTrue(fields.has("name") && fields.has("image_url"));

        // An unknown status is rejected while reading the body.
        var unknownStatus =
                mvc.perform(Mvc.json(post(base), "{\"name\":\"A\",\"status\":\"HIDDEN\"}"))
                        .andReturn()
                        .getResponse();
        assertEquals(400, unknownStatus.getStatus());
        assertTrue(Mvc.body(unknownStatus).path("data").path("fields").has("status"));
        assertEquals(
                400,
                mvc.perform(Mvc.json(post(base + "/all"), "{\"sortDirection\":\"UP\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        for (var request : List.of(get(base + ID), delete(base + ID))) {
            var response = mvc.perform(request).andReturn().getResponse();
            assertEquals(404, response.getStatus());
            assertEquals("NOT_FOUND", Mvc.body(response).path("data").path("errorCode").asText());
        }
        assertEquals(400, mvc.perform(get(base + "/abc")).andReturn().getResponse().getStatus());
    }

    // ----- movie types -----

    @Test
    void movieTypeEndpoints() throws Exception {
        var service =
                new MovieTypeService(null, null, null) {
                    @Override
                    public MovieTypeResponse get(long id) {
                        return TYPE;
                    }

                    @Override
                    public PaginationResponse<MovieTypeResponse> search(CatalogFilter filter) {
                        return page(TYPE);
                    }

                    @Override
                    public MovieTypeResponse create(MovieTypeRequest request) {
                        return TYPE;
                    }

                    @Override
                    public MovieTypeResponse update(long id, MovieTypeRequest request) {
                        return TYPE;
                    }

                    @Override
                    public MovieTypeResponse delete(long id) {
                        throw notFound();
                    }
                };
        var mvc = Mvc.of(new AdminMovieTypeController(service));
        var base = "/api/v1/admin/movie-types";

        assertEquals(200, mvc.perform(get(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(post(base + "/all"), "{}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                201,
                mvc.perform(Mvc.json(post(base), "{\"name\":\"Film\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(put(base + ID), "{\"name\":\"Film\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(404, mvc.perform(delete(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                400, mvc.perform(Mvc.json(post(base), "{}")).andReturn().getResponse().getStatus());
    }

    // ----- groups -----

    @Test
    void groupEndpoints() throws Exception {
        var service =
                new MovieGroupService(null, null, null) {
                    @Override
                    public MovieGroupResponse get(long id) {
                        return GROUP;
                    }

                    @Override
                    public PaginationResponse<MovieGroupResponse> search(CatalogFilter filter) {
                        return page(GROUP);
                    }

                    @Override
                    public MovieGroupResponse create(MovieGroupRequest request) {
                        return GROUP;
                    }

                    @Override
                    public MovieGroupResponse update(long id, MovieGroupRequest request) {
                        return GROUP;
                    }

                    @Override
                    public MovieGroupResponse delete(long id) {
                        return GROUP;
                    }
                };
        var mvc = Mvc.of(new AdminGroupController(service));
        var base = "/api/v1/admin/groups";

        assertEquals(200, mvc.perform(get(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(post(base + "/all"), "{}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                201,
                mvc.perform(Mvc.json(post(base), "{\"name\":\"Featured\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(put(base + ID), "{\"name\":\"Featured\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(200, mvc.perform(delete(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                400,
                mvc.perform(Mvc.json(put(base + ID), "{\"name\":\"x\",\"sort_order\":\"a\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    // ----- movies -----

    @Test
    void adminMovieEndpoints() throws Exception {
        var service =
                Fake.of(CatalogService.class)
                        .returns("getMovie", TestData.movie())
                        .returns("searchMovies", page(TestData.movie()))
                        .returns("createMovie", TestData.movie())
                        .returns("updateMovie", TestData.movie())
                        .on(
                                "deleteMovie",
                                args -> {
                                    throw notFound();
                                })
                        .build();
        var mvc = Mvc.of(new AdminMovieController(service));
        var base = "/api/v1/admin/movies";
        var movie = "{\"title\":\"Example\",\"rating\":7.5,\"category_id\":null}";

        assertEquals(200, mvc.perform(get(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(post(base + "/all"), "{\"categoryId\":1}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                201,
                mvc.perform(Mvc.json(post(base), movie)).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(put(base + ID), movie)).andReturn().getResponse().getStatus());
        assertEquals(404, mvc.perform(delete(base + ID)).andReturn().getResponse().getStatus());
    }

    @Test
    void adminMovieValidation() throws Exception {
        var mvc = Mvc.of(new AdminMovieController(Fake.of(CatalogService.class).build()));
        var base = "/api/v1/admin/movies";

        var response =
                mvc.perform(Mvc.json(post(base), "{\"title\":\" \",\"rating\":11,\"group_id\":0}"))
                        .andReturn()
                        .getResponse();
        var fields = Mvc.body(response).path("data").path("fields");
        assertEquals(400, response.getStatus());
        assertTrue(fields.has("title") && fields.has("rating") && fields.has("group_id"));
        assertEquals(
                400,
                mvc.perform(Mvc.json(post(base + "/all"), "{\"groupId\":-1}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(
                400,
                mvc.perform(Mvc.json(post(base), "{not json"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    // ----- public catalog -----

    private static MockMvc publicMvc(Fake<PublicCatalogService> fake) {
        return Mvc.of(new PublicCatalog(fake.build()));
    }

    @Test
    void publicMoviesUseDefaultsAndFilters() throws Exception {
        var fake = Fake.of(PublicCatalogService.class).returns("movies", List.of(TestData.movie()));
        var mvc = publicMvc(fake);

        var response = mvc.perform(get("/api/v1/movies")).andReturn().getResponse();
        assertEquals(200, response.getStatus());
        assertEquals("Example", Mvc.body(response).path("data").path(0).path("title").asText());
        mvc.perform(get("/api/v1/movies?q=ex&category=1&page=2"));
        var query = (MovieQuery) fake.argsOf(1)[0];
        assertEquals("ex", query.getQ());
        assertEquals(1L, query.getCategory());
        assertEquals(2, query.getPage());
    }

    @Test
    void publicMoviesRejectInvalidParameters() throws Exception {
        var mvc = publicMvc(Fake.of(PublicCatalogService.class));

        for (String query : List.of("page=-1", "category=0", "page=abc")) {
            var response = mvc.perform(get("/api/v1/movies?" + query)).andReturn().getResponse();
            assertEquals(400, response.getStatus(), query);
            assertEquals(
                    "VALIDATION_FAILED",
                    Mvc.body(response).path("data").path("errorCode").asText(),
                    query);
        }
    }

    @Test
    void publicHomeAcceptsOptionalFilters() throws Exception {
        var home = new HomeResponse(List.of(), List.of(), List.of(), List.of());
        var fake = Fake.of(PublicCatalogService.class).returns("home", home);
        var mvc = publicMvc(fake);

        assertEquals(
                200,
                mvc.perform(get("/api/v1/movies/home?category=3"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(3L, fake.argsOf(0)[0]);
        assertEquals(
                400,
                mvc.perform(get("/api/v1/movies/home?group=0"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    @Test
    void publicMovieAndMissingMovie() throws Exception {
        var found =
                publicMvc(
                        Fake.of(PublicCatalogService.class).returns("getMovie", TestData.movie()));
        assertEquals(
                200, found.perform(get("/api/v1/movies/7")).andReturn().getResponse().getStatus());

        var missing =
                publicMvc(
                        Fake.of(PublicCatalogService.class)
                                .on(
                                        "getMovie",
                                        args -> {
                                            throw com.movie.exception.ApiException.notFound(
                                                    "MOVIE_NOT_FOUND", "Record not found");
                                        }));
        var response = missing.perform(get("/api/v1/movies/99")).andReturn().getResponse();
        assertEquals(404, response.getStatus());
        assertEquals("MOVIE_NOT_FOUND", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void publicLists() throws Exception {
        var mvc =
                publicMvc(
                        Fake.of(PublicCatalogService.class)
                                .returns("categories", List.of(CATEGORY))
                                .returns("movieTypes", List.of(TYPE))
                                .returns("groups", List.of(GROUP)));

        for (String path : List.of("/api/v1/categories", "/api/v1/movie-types", "/api/v1/groups")) {
            var response = mvc.perform(get(path)).andReturn().getResponse();
            assertEquals(200, response.getStatus(), path);
            assertEquals(1, Mvc.body(response).path("data").size(), path);
        }
    }
}

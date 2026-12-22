package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.controller.AdminCategoryController;
import com.movie.features.masterdata.controller.AdminGroupController;
import com.movie.features.masterdata.controller.AdminMovieController;
import com.movie.features.masterdata.controller.AdminMovieTypeController;
import com.movie.features.masterdata.controller.PublicCatalog;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieHomeFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieService;
import com.movie.features.masterdata.service.impl.CategoryServiceImpl;
import com.movie.features.masterdata.service.impl.MovieGroupServiceImpl;
import com.movie.features.masterdata.service.impl.MovieTypeServiceImpl;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;
import com.movie.support.Mvc;
import com.movie.support.TestData;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/** Admin catalog endpoints (categories, groups, movie types, movies) and the public catalog. */
class CatalogControllersTest {
    private static final UUID MISSING_ID = UUID.fromString("99999999-9999-9999-9999-999999999999");
    private static final String ID = "/" + TestData.ID;
    private static final CategoryResponse CATEGORY = TestData.category();
    private static final MovieTypeResponse TYPE =
            new MovieTypeResponse(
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
        return ApiException.notFound("Record not found");
    }

    // ----- categories -----

    private static CategoryService categories(boolean missing) {
        return new CategoryServiceImpl(null, null, null, null) {
            @Override
            public CategoryResponse get(UUID id) {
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
            public CategoryResponse update(UUID id, CategoryRequest request) {
                return CATEGORY;
            }

            @Override
            public CategoryResponse delete(UUID id) {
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
                new MovieTypeServiceImpl(null, null, null) {
                    @Override
                    public MovieTypeResponse get(UUID id) {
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
                    public MovieTypeResponse update(UUID id, MovieTypeRequest request) {
                        return TYPE;
                    }

                    @Override
                    public MovieTypeResponse delete(UUID id) {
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
                new MovieGroupServiceImpl(null, null, null) {
                    @Override
                    public MovieGroupResponse get(UUID id) {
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
                    public MovieGroupResponse update(UUID id, MovieGroupRequest request) {
                        return GROUP;
                    }

                    @Override
                    public MovieGroupResponse delete(UUID id) {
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
        var mvc = Mvc.of(new AdminMovieController(new MovieServiceStub()));
        var base = "/api/v1/admin/movies";
        var movie = "{\"title\":\"Example\",\"rating\":7.5,\"category_id\":null}";

        assertEquals(200, mvc.perform(get(base + ID)).andReturn().getResponse().getStatus());
        assertEquals(
                200,
                mvc.perform(Mvc.json(post(base + "/all"), "{\"categoryId\":\"" + TestData.ID + "\"}"))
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
        var mvc = Mvc.of(new AdminMovieController(new MovieServiceStub()));
        var base = "/api/v1/admin/movies";

        var response =
                mvc.perform(
                                Mvc.json(
                                        post(base),
                                        "{\"title\":\" \",\"rating\":11,\"duration_seconds\":-1}"))
                        .andReturn()
                        .getResponse();
        var fields = Mvc.body(response).path("data").path("fields");
        assertEquals(400, response.getStatus());
        assertTrue(fields.has("title") && fields.has("rating") && fields.has("duration_seconds"));
        assertEquals(
                400,
                mvc.perform(Mvc.json(post(base + "/all"), "{\"groupId\":\"not-a-uuid\"}"))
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

    private static class MovieServiceStub implements MovieService {
        private PublicMovieFilter query;
        private UUID homeCategory;

        @Override
        public MovieResponse getMovie(UUID id) {
            if (MISSING_ID.equals(id))
                throw ApiException.notFound(
                        "MOVIE_NOT_FOUND", "Record not found");
            return TestData.movie();
        }

        @Override
        public PaginationResponse<MovieResponse> searchMovies(MovieFilter filter) {
            return page(TestData.movie());
        }

        @Override
        public MovieResponse createMovie(MovieRequest request) {
            return TestData.movie();
        }

        @Override
        public MovieResponse updateMovie(UUID id, MovieRequest request) {
            return TestData.movie();
        }

        @Override
        public MovieResponse deleteMovie(UUID id) {
            throw notFound();
        }

        @Override
        public PaginationResponse<MovieResponse> movies(PublicMovieFilter query) {
            this.query = query;
            return page(TestData.movie());
        }

        @Override
        public HomeResponse home(MovieHomeFilter filter) {
            homeCategory = filter.getCategoryId();
            return new HomeResponse(List.of(), List.of(), List.of(), List.of());
        }
    }

    private static MockMvc publicMvc(MovieService movies) {
        return Mvc.of(
                new PublicCatalog(
                        movies,
                        new CategoryServiceImpl(null, null, null, null) {
                            @Override
                            public PaginationResponse<CategoryResponse> published(
                                    PageCriteria filter) {
                                return page(CATEGORY);
                            }
                        },
                        new MovieTypeServiceImpl(null, null, null) {
                            @Override
                            public PaginationResponse<MovieTypeResponse> published(
                                    PageCriteria filter) {
                                return page(TYPE);
                            }
                        },
                        new MovieGroupServiceImpl(null, null, null) {
                            @Override
                            public PaginationResponse<MovieGroupResponse> published(
                                    PageCriteria filter) {
                                return page(GROUP);
                            }
                        }));
    }

    @Test
    void publicMoviesUseDefaultsAndFilters() throws Exception {
        var service = new MovieServiceStub();
        var mvc = publicMvc(service);

        var response =
                mvc.perform(Mvc.json(post("/api/v1/movies/all"), "{}")).andReturn().getResponse();
        assertEquals(200, response.getStatus());
        assertEquals(
                "Example",
                Mvc.body(response).path("data").path("content").path(0).path("title").asText());
        mvc.perform(
                Mvc.json(
                        post("/api/v1/movies/all"),
                        "{\"search\":\"ex\",\"categoryId\":\"" + TestData.ID + "\",\"pageNo\":2}"));
        var query = service.query;
        assertEquals("ex", query.getSearch());
        assertEquals(TestData.ID, query.getCategoryId());
        assertEquals(2, query.getPageNo());
    }

    @Test
    void publicMoviesRejectInvalidBodyFilters() throws Exception {
        var mvc = publicMvc(new MovieServiceStub());

        for (String query :
                List.of("{\"pageNo\":0}", "{\"categoryId\":\"bad\"}", "{\"pageSize\":101}")) {
            var response =
                    mvc.perform(Mvc.json(post("/api/v1/movies/all"), query))
                            .andReturn()
                            .getResponse();
            assertEquals(400, response.getStatus(), query);
            assertEquals(
                    "VALIDATION_FAILED",
                    Mvc.body(response).path("data").path("errorCode").asText(),
                    query);
        }
    }

    @Test
    void publicHomeAcceptsOptionalFilters() throws Exception {
        var service = new MovieServiceStub();
        var mvc = publicMvc(service);

        assertEquals(
                200,
                mvc.perform(
                                Mvc.json(
                                        post("/api/v1/movies/home"),
                                        "{\"categoryId\":\"" + TestData.ID + "\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
        assertEquals(TestData.ID, service.homeCategory);
        assertEquals(
                400,
                mvc.perform(Mvc.json(post("/api/v1/movies/home"), "{\"groupId\":\"bad\"}"))
                        .andReturn()
                        .getResponse()
                        .getStatus());
    }

    @Test
    void publicMovieAndMissingMovie() throws Exception {
        var mvc = publicMvc(new MovieServiceStub());
        assertEquals(
                200,
                mvc.perform(get("/api/v1/movies" + ID)).andReturn().getResponse().getStatus());

        var response = mvc.perform(get("/api/v1/movies/" + MISSING_ID)).andReturn().getResponse();
        assertEquals(404, response.getStatus());
        assertEquals("MOVIE_NOT_FOUND", Mvc.body(response).path("data").path("errorCode").asText());
    }

    @Test
    void publicLists() throws Exception {
        var mvc = publicMvc(new MovieServiceStub());

        for (String path :
                List.of(
                        "/api/v1/categories/all",
                        "/api/v1/movie-types/all",
                        "/api/v1/groups/all")) {
            var response =
                    mvc.perform(Mvc.json(post(path), "{\"pageNo\":1,\"pageSize\":1}"))
                            .andReturn()
                            .getResponse();
            assertEquals(200, response.getStatus(), path);
            assertEquals(1, Mvc.body(response).path("data").path("content").size(), path);
        }
    }
}

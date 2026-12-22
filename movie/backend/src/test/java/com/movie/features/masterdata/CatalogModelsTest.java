package com.movie.features.masterdata;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.features.masterdata.controller.PublicCatalog;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.repository.CatalogRepository;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.masterdata.service.impl.CategoryServiceImpl;
import com.movie.features.masterdata.service.impl.MovieGroupServiceImpl;
import com.movie.features.masterdata.service.impl.MovieServiceImpl;
import com.movie.features.masterdata.service.impl.MovieTypeServiceImpl;
import com.movie.support.Props;

import jakarta.validation.Validation;

import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.server.ResponseStatusException;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;

class CatalogModelsTest {
    private static final Set<String> PEERTUBE =
            Set.of("https://peertube.example.org");

    @Test
    void publicAdRoutesHaveNoHandlers() throws Exception {
        var mvc =
                MockMvcBuilders.standaloneSetup(new PublicCatalog(null, null, null, null)).build();

        assertEquals(404, mvc.perform(get("/api/v1/ads")).andReturn().getResponse().getStatus());
        for (String event : List.of("impression", "click")) {
            var response = mvc.perform(post("/api/v1/ads/1/" + event)).andReturn().getResponse();
            assertEquals(404, response.getStatus());
        }
    }

    @Test
    void homeResponseContainsOnlyMovieLists() {
        var home = new HomeResponse(List.of(), List.of(), List.of(), List.of());
        var payload = new ObjectMapper().valueToTree(home);
        var fields = new HashSet<String>();
        payload.fieldNames().forEachRemaining(fields::add);

        assertEquals(Set.of("featured", "trending", "latest", "top"), fields);
        payload.forEach(section -> assertTrue(section.isArray()));
    }

    @Test
    void categoryRequestValidatesStatusAndImageLength() {
        try (var validation = Validation.buildDefaultValidatorFactory()) {
            var validator = validation.getValidator();
            var request = new CategoryRequest();
            request.setName("Science Fiction");
            assertTrue(validator.validate(request).isEmpty());

            request.setStatus(null);
            request.setImage_url("x".repeat(256));
            var invalidFields =
                    validator.validate(request).stream()
                            .map(violation -> violation.getPropertyPath().toString())
                            .collect(Collectors.toSet());
            assertEquals(Set.of("image_url"), invalidFields);
        }
    }

    @Test
    void movieAssociationsUseUuidPrimaryAndForeignKeys() {
        var registry =
                new StandardServiceRegistryBuilder()
                        .applySetting(
                                "hibernate.dialect", "org.hibernate.dialect.PostgreSQLDialect")
                        .applySetting("hibernate.boot.allow_jdbc_metadata_access", false)
                        .build();
        try {
            var metadata =
                    new MetadataSources(registry)
                            .addAnnotatedClasses(
                                    Movie.class, Category.class, MovieType.class, MovieGroup.class)
                            .buildMetadata();
            try (var factory = metadata.buildSessionFactory()) {
                for (Class<?> entity :
                        List.of(Movie.class, Category.class, MovieType.class, MovieGroup.class)) {
                    var mapping = metadata.getEntityBinding(entity.getName());
                    assertEquals(
                            "id", mapping.getIdentifier().getColumns().getFirst().getName());
                }
                var movie = metadata.getEntityBinding(Movie.class.getName());
                for (String name : List.of("category", "movieType", "group")) {
                    var property = movie.getProperty(name);
                    assertTrue(property.isOptional(), name);
                    assertTrue(property.getColumns().getFirst().isNullable(), name);
                }
                assertNotNull(factory.getMetamodel().entity(Movie.class));
            }
        } finally {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    @Test
    void movieCanBeCreatedWithoutAssociationsAndUpdatedToClearThem() throws Exception {
        var request =
                new ObjectMapper()
                        .readValue(
                                """
                                {
                                  "title": "Example Movie",
                                  "rating": 7.5,
                                  "category_id": null,
                                  "movie_type_id": null,
                                  "group_id": null
                                }
                                """,
                                MovieRequest.class);
        try (var validation = Validation.buildDefaultValidatorFactory()) {
            assertTrue(validation.getValidator().validate(request).isEmpty());
        }

        var saved = new AtomicReference<Movie>();
        var movieId = UUID.randomUUID();
        var movies =
                stub(
                        MovieRepository.class,
                        (proxy, method, args) ->
                                switch (method.getName()) {
                                    case "findByIdAndIsDeletedFalse" ->
                                            Optional.ofNullable(saved.get())
                                                    .filter(movie -> movie.getId().equals(args[0]))
                                                    .filter(movie -> !movie.getIsDeleted());
                                    case "saveAndFlush" -> {
                                        Movie movie = (Movie) args[0];
                                        if (movie.getId() == null) movie.setId(movieId);
                                        saved.set(movie);
                                        yield movie;
                                    }
                                    default -> throw new AssertionError(method);
                                });
        var mapper = Mappers.getMapper(CatalogMapper.class);
        var service =
                new MovieServiceImpl(
                        new CategoryServiceImpl(null, mapper, null, null),
                        new MovieTypeServiceImpl(null, mapper, null),
                        new MovieGroupServiceImpl(null, mapper, null),
                        new CatalogRepository(movies, mapper, Props.catalog(), null),
                        mapper,
                        null,
                        null,
                        null);

        var created = service.createMovie(request);
        assertEquals(movieId, created.getId());
        assertEquals("Example Movie", created.getTitle());
        assertEquals(new BigDecimal("7.5"), created.getRating());

        var fields = new HashSet<String>();
        new ObjectMapper().valueToTree(created).fieldNames().forEachRemaining(fields::add);
        assertEquals(
                Set.of(
                        "id",
                        "title",
                        "rating",
                        "thumbnail_url",
                        "provider",
                        "video_url",
                        "embed_url",
                        "external_video_id",
                        "duration_seconds",
                        "category_id",
                        "category",
                        "category_km",
                        "movie_type_id",
                        "movie_type",
                        "movie_type_km",
                        "group_id",
                        "group",
                        "group_km"),
                fields);
        assertNull(created.getThumbnail_url());
        assertNull(created.getEmbed_url());
        assertNoMovieAssociations(created, saved.get());

        var category = new Category();
        category.setId(UUID.randomUUID());
        var movieType = new MovieType();
        movieType.setId(UUID.randomUUID());
        var group = new MovieGroup();
        group.setId(UUID.randomUUID());
        saved.get().setCategory(category);
        saved.get().setMovieType(movieType);
        saved.get().setGroup(group);

        var updated = service.updateMovie(created.getId(), request);
        assertEquals(created.getId(), updated.getId());
        assertNoMovieAssociations(updated, saved.get());

        assertEquals(created.getId(), service.deleteMovie(created.getId()).getId());
        assertTrue(saved.get().getIsDeleted());
        assertNotNull(saved.get().getDeletedAt());
        var missing =
                assertThrows(
                        ResponseStatusException.class,
                        () -> service.updateMovie(created.getId(), request));
        assertEquals(404, missing.getStatusCode().value());
    }

    private static void assertNoMovieAssociations(MovieResponse response, Movie movie) {
        assertAll(
                () -> assertNull(response.getCategory_id()),
                () -> assertNull(response.getMovie_type_id()),
                () -> assertNull(response.getGroup_id()),
                () -> assertNull(movie.getCategory()),
                () -> assertNull(movie.getMovieType()),
                () -> assertNull(movie.getGroup()));
    }

    private static <T> T stub(Class<T> type, InvocationHandler handler) {
        return type.cast(
                Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler));
    }
}

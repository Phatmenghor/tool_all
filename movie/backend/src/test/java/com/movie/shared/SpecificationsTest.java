package com.movie.shared;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.movie.features.auth.dto.filter.RoleFilterRequest;
import com.movie.features.auth.dto.filter.UserFilterRequest;
import com.movie.features.auth.models.Role;
import com.movie.features.auth.models.User;
import com.movie.features.auth.specification.RoleSpecification;
import com.movie.features.auth.specification.UserSpecification;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieQuery;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.features.video.models.VideoProvider;
import com.movie.features.video.specification.VideoProviderSpecification;
import com.movie.shared.pagination.PaginationUtils;
import com.movie.shared.specification.BaseSpecification;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;

import org.hibernate.SessionFactory;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/** Filter specifications compiled by Hibernate's criteria API (no database connection). */
class SpecificationsTest {
    private static StandardServiceRegistry registry;
    private static SessionFactory factory;

    @BeforeAll
    static void start() {
        registry =
                new StandardServiceRegistryBuilder()
                        .applySetting(
                                "hibernate.dialect", "org.hibernate.dialect.PostgreSQLDialect")
                        .applySetting("hibernate.boot.allow_jdbc_metadata_access", false)
                        .build();
        factory =
                new MetadataSources(registry)
                        .addAnnotatedClasses(
                                Movie.class,
                                Category.class,
                                MovieType.class,
                                MovieGroup.class,
                                User.class,
                                Role.class,
                                VideoProvider.class)
                        .buildMetadata()
                        .buildSessionFactory();
    }

    @AfterAll
    static void stop() {
        factory.close();
        StandardServiceRegistryBuilder.destroy(registry);
    }

    private static <T> String render(Class<T> type, Specification<T> specification) {
        CriteriaBuilder builder = factory.getCriteriaBuilder();
        CriteriaQuery<T> query = builder.createQuery(type);
        var root = query.from(type);
        var predicate = specification.toPredicate(root, query, builder);
        query.select(root);
        if (predicate != null) query.where(predicate);
        return ((org.hibernate.query.sqm.tree.select.SqmSelectStatement<?>) query).toHqlString();
    }

    @Test
    void activeExcludesSoftDeletedRows() {
        assertTrue(render(Movie.class, BaseSpecification.active()).contains("isDeleted"));
    }

    @Test
    void searchAndEqualityFiltersAreNoOpsWhenEmpty() {
        assertTrue(!render(Movie.class, BaseSpecification.search(" ", "title")).contains("title"));
        assertTrue(
                !render(Movie.class, BaseSpecification.equalIfPresent("title", " "))
                        .contains("title"));
        assertTrue(
                !render(Movie.class, BaseSpecification.containsText(null, "title"))
                        .contains("title"));
        assertTrue(
                render(Movie.class, BaseSpecification.equalIfPresent("title", "Dune"))
                        .contains("Dune"));
    }

    @Test
    void likePatternDropsWildcards() {
        assertEquals("%abc%", BaseSpecification.likePattern("  A%b_C "));
        assertEquals(null, BaseSpecification.likePattern(" "));
        assertEquals(null, BaseSpecification.likePattern(null));
    }

    @Test
    void movieFiltersCombineSearchAndAssociations() {
        var filter = new MovieFilter();
        filter.setSearch("dune");
        filter.setCategoryId(3L);
        filter.setGroupId(5L);

        var sql = render(Movie.class, CatalogSpecification.adminMovies(filter));

        assertTrue(sql.contains("isDeleted"), sql);
        assertTrue(sql.contains("title"), sql);
        assertTrue(sql.contains("catalogId"), sql);
        assertTrue(sql.contains("dune"), sql);
    }

    @Test
    void publicMovieQueryFiltersByTitleAndAssociations() {
        var sql =
                render(
                        Movie.class,
                        CatalogSpecification.publicMovies(
                                new MovieQuery("dune", 1L, 2L, 3L, null, null)));

        assertTrue(
                sql.contains("title") && sql.contains("catalogId") && sql.contains("isDeleted"),
                sql);
    }

    @Test
    void homeGroupMatchesAnActiveNamedGroup() {
        var sql = render(Movie.class, CatalogSpecification.homeGroup("Featured"));

        assertTrue(sql.contains("featured") && sql.contains("ACTIVE"), sql);
    }

    @Test
    void namedEntriesFilterAdminAndPublishedLists() {
        var filter = new CatalogFilter();
        filter.setSearch("act");
        filter.setLocale("km");
        filter.setSortDirection("ASC");

        assertTrue(
                render(Category.class, CatalogSpecification.adminNamedEntries(filter))
                        .contains("nameKm"));
        assertTrue(
                render(Category.class, CatalogSpecification.publishedNamedEntries())
                        .contains("ACTIVE"));
    }

    @Test
    void orderingFollowsSortFieldAndDirection() {
        var builder = factory.getCriteriaBuilder();
        for (var sort : new String[] {"id", "createdAt", "name"}) {
            var filter = new CatalogFilter();
            filter.setSortBy(sort);
            filter.setSortDirection("asc");
            var query = builder.createQuery(Category.class);
            var root = query.from(Category.class);
            CatalogSpecification.<Category>adminNamedEntries(filter)
                    .toPredicate(root, query, builder);
            assertEquals(2, query.getOrderList().size(), sort);
        }
    }

    @Test
    void pageRequestsAreOneBasedWithDefaults() {
        var filter = new CatalogFilter();
        filter.setPageNo(3);
        filter.setPageSize(20);
        assertEquals(2, CatalogSpecification.page(filter).getPageNumber());
        assertEquals(20, CatalogSpecification.page(filter).getPageSize());
        filter.setPageNo(null);
        filter.setPageSize(null);
        assertEquals(0, CatalogSpecification.page(filter).getPageNumber());
        assertEquals(15, CatalogSpecification.page(new MovieFilter()).getPageSize());
    }

    @Test
    void userFilterSupportsStatusRoleAndProvider() {
        var filter = new UserFilterRequest();
        filter.setStatus("ACTIVE");
        filter.setRole("editor");
        filter.setSearch("a");

        var sql = render(User.class, UserSpecification.filter(filter));

        assertTrue(sql.contains("enabled") && sql.contains("EDITOR") && sql.contains("email"), sql);
        filter.setStatus("INACTIVE");
        assertTrue(render(User.class, UserSpecification.filter(filter)).contains("false"));
        filter.setAuthProvider("GOOGLE");
        assertTrue(render(User.class, UserSpecification.filter(filter)).length() > 0);
    }

    @Test
    void userFilterRejectsAnUnknownStatus() {
        var filter = new UserFilterRequest();
        filter.setStatus("BANNED");

        assertEquals(
                400,
                assertThrows(ResponseStatusException.class, () -> UserSpecification.filter(filter))
                        .getStatusCode()
                        .value());
    }

    @Test
    void roleFilterSearchesNameCodeAndDescription() {
        var filter = new RoleFilterRequest();
        filter.setSearch("ed");

        var sql = render(Role.class, RoleSpecification.filter(filter));

        assertTrue(
                sql.contains("name") && sql.contains("code") && sql.contains("description"), sql);
    }

    @Test
    void videoProviderSpecifications() {
        assertTrue(
                render(VideoProvider.class, VideoProviderSpecification.enabled())
                        .contains("enabled"));
        assertTrue(
                render(VideoProvider.class, VideoProviderSpecification.byCode("PEERTUBE"))
                        .contains("PEERTUBE"));
    }

    @Test
    void pageableUsesAllowListedSortFieldsAndStableTieBreaker() {
        var allowed = Map.of("name", "name", "createdAt", "createdAt");

        var sorted =
                PaginationUtils.createPageable(2, 10, "name", "ASC", allowed, "createdAt", "id");
        assertEquals(1, sorted.getPageNumber());
        assertEquals(Sort.by(Sort.Direction.ASC, "name", "id"), sorted.getSort());

        var fallback =
                PaginationUtils.createPageable(
                        null, null, "password", "weird", allowed, "createdAt", "id");
        assertEquals(0, fallback.getPageNumber());
        assertEquals(15, fallback.getPageSize());
        assertEquals(Sort.by(Sort.Direction.DESC, "createdAt", "id"), fallback.getSort());

        var byId = PaginationUtils.createPageable(1, 5, null, null, allowed, "id", "id");
        assertEquals(Sort.by(Sort.Direction.DESC, "id"), byId.getSort());
    }
}

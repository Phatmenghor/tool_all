package com.movie.features.masterdata.specification;

import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.models.Movie;
import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.enums.EntityStatus;
import com.movie.shared.specification.BaseSpecification;

import org.springframework.data.jpa.domain.Specification;

import java.util.Locale;

/** Filters for movies and the named catalog entries; ordering is done by the pageable. */
public final class CatalogSpecification extends BaseSpecification {
    private CatalogSpecification() {}

    /** Movie list: not deleted, title search and association filters. */
    public static Specification<Movie> movies(MovieFilter filter) {
        return CatalogSpecification.<Movie>active()
                .and(containsText(filter.getSearch(), "title"))
                .and(
                        movieAssociations(
                                filter.getCategoryId(),
                                filter.getMovieTypeId(),
                                filter.getGroupId()));
    }

    /** Optional category, movie type and group filters by numeric catalog id. */
    public static Specification<Movie> movieAssociations(
            Long category, Long movieType, Long group) {
        return CatalogSpecification.<Movie>equalIfPresent("category.categoryId", category)
                .and(equalIfPresent("movieType.movieTypeId", movieType))
                .and(equalIfPresent("group.movieGroupId", group));
    }

    /** Movies in the active, not-deleted group with the given name. */
    public static Specification<Movie> homeGroup(String groupName) {
        return (root, query, cb) -> {
            var group = root.join("group");
            return cb.and(
                    cb.equal(cb.lower(group.get("name")), groupName.toLowerCase(Locale.ROOT)),
                    cb.equal(group.get("status"), EntityStatus.ACTIVE),
                    cb.isFalse(group.get("isDeleted")));
        };
    }

    /** List of categories, movie types or groups: not deleted, name search. */
    public static <T extends BaseUUIDEntity> Specification<T> namedEntries(PageCriteria filter) {
        return CatalogSpecification.<T>active()
                .and(containsText(filter.getSearch(), "name", "nameKm"));
    }

    /** Public list of categories, movie types or groups: not deleted and ACTIVE. */
    public static <T extends BaseUUIDEntity> Specification<T> publishedNamedEntries(
            PageCriteria filter) {
        return CatalogSpecification.<T>namedEntries(filter)
                .and(equalIfPresent("status", EntityStatus.ACTIVE));
    }
}

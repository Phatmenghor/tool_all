package com.shadowtools.free.features.movie.movies.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "movie/movies",
        constraints = {MOVIE, RATING})
public class Movie extends BaseEntity {
    private String title;
    private String releaseDate;
    private String poster;
    private String video;
    private Number year;
    private Number rating;
    private Number views;
    private Boolean featured;

    @Relation("movie/genres")
    private Long genreId;

    @Relation("movie/countries")
    private Long countryId;

    @Relation("movie/actors")
    private Long actorId;

    @Relation("movie/directors")
    private Long directorId;
}

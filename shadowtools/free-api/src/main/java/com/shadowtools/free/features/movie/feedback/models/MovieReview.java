package com.shadowtools.free.features.movie.feedback.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "movie/reviews",
        constraints = {RATING})
public class MovieReview extends BaseEntity {
    private Number rating;

    @Relation("users")
    private Long userId;

    @Relation("movie/movies")
    private Long movieId;
}

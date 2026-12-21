package com.shadowtools.free.features.movie.feedback.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("movie/comments")
public class Comment extends BaseEntity {
    @Relation("users")
    private Long userId;

    @Relation("movie/movies")
    private Long movieId;
}

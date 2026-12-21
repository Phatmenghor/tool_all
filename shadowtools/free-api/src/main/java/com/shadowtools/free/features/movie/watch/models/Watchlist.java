package com.shadowtools.free.features.movie.watch.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("movie/watchlists")
public class Watchlist extends BaseEntity {
    @Relation("users")
    private Long userId;

    @Relation("movie/movies")
    private Long movieId;
}

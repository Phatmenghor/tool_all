package com.movie.features.comment.specification;

import com.movie.features.comment.models.MovieComment;
import com.movie.shared.specification.BaseSpecification;

import org.springframework.data.jpa.domain.Specification;

import java.util.UUID;

public final class CommentSpecification extends BaseSpecification {
    private CommentSpecification() {}

    public static Specification<MovieComment> comments(UUID movieId, UUID userId, String term) {
        return BaseSpecification.<MovieComment>active()
                .and(equalIfPresent("movie.id", movieId))
                .and(equalIfPresent("user.id", userId))
                .and(containsText(term, "content", "movie.title", "user.displayName"));
    }
}

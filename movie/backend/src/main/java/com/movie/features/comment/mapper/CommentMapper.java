package com.movie.features.comment.mapper;

import com.movie.features.comment.dto.response.CommentResponse;
import com.movie.features.comment.models.MovieComment;

import org.springframework.stereotype.Component;

@Component
public class CommentMapper {
    public CommentResponse toResponse(MovieComment comment) {
        var movie = comment.getMovie();
        var user = comment.getUser();
        return new CommentResponse(
                comment.getId(),
                movie == null ? null : movie.getId(),
                movie == null ? null : movie.getTitle(),
                user == null ? null : user.getId(),
                user == null ? null : user.getDisplayName(),
                user == null ? null : user.getAvatarUrl(),
                comment.getContent(),
                comment.getCreatedAt(),
                comment.getUpdatedAt());
    }
}

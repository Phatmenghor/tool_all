package com.movie.features.comment.dto.response;

import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

@Value
public class CommentResponse {
    UUID id;
    UUID movie_id;
    String movie_title;
    UUID user_id;
    String author_name;
    String author_avatar;
    String content;
    LocalDateTime created_at;
    LocalDateTime updated_at;
}

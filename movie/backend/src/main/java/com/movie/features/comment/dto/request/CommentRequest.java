package com.movie.features.comment.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Value;

import java.util.UUID;

@Value
public class CommentRequest {
    @NotNull UUID movie_id;

    @NotBlank
    @Size(max = 2000)
    String content;
}

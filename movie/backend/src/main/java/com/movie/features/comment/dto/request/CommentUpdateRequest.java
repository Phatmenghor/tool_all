package com.movie.features.comment.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class CommentUpdateRequest {
    @NotBlank
    @Size(max = 2000)
    String content;
}

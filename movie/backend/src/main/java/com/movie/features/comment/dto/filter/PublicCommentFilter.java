package com.movie.features.comment.dto.filter;

import com.movie.shared.dto.PageFilter;

import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.UUID;

import jakarta.validation.constraints.NotNull;

@Data
@EqualsAndHashCode(callSuper = true)
public class PublicCommentFilter extends PageFilter {
    @NotNull
    private UUID movieId;
}

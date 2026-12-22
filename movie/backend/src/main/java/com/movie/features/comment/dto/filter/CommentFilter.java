package com.movie.features.comment.dto.filter;

import com.movie.shared.dto.PageFilter;

import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.UUID;

@Data
@EqualsAndHashCode(callSuper = true)
public class CommentFilter extends PageFilter {
    private UUID movieId;
    private UUID userId;
}

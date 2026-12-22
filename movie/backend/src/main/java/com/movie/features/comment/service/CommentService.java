package com.movie.features.comment.service;

import com.movie.features.comment.dto.filter.CommentFilter;
import com.movie.features.comment.dto.filter.PublicCommentFilter;
import com.movie.features.comment.dto.request.CommentRequest;
import com.movie.features.comment.dto.request.CommentUpdateRequest;
import com.movie.features.comment.dto.response.CommentResponse;
import com.movie.security.Security;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

public interface CommentService {
    PaginationResponse<CommentResponse> publicComments(PublicCommentFilter filter);

    CommentResponse create(CommentRequest request, Security.Principal actor);

    CommentResponse update(UUID id, CommentUpdateRequest request, Security.Principal actor);

    CommentResponse delete(UUID id, Security.Principal actor);

    PaginationResponse<CommentResponse> search(CommentFilter filter);

    CommentResponse get(UUID id);

    CommentResponse adminDelete(UUID id);
}

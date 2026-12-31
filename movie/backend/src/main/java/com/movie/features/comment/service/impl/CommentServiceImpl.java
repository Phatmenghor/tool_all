package com.movie.features.comment.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.auth.models.User;
import com.movie.features.auth.repository.AccountRepository;
import com.movie.features.comment.dto.filter.CommentFilter;
import com.movie.features.comment.dto.filter.PublicCommentFilter;
import com.movie.features.comment.dto.request.CommentRequest;
import com.movie.features.comment.dto.request.CommentUpdateRequest;
import com.movie.features.comment.dto.response.CommentResponse;
import com.movie.features.comment.mapper.CommentMapper;
import com.movie.features.comment.models.MovieComment;
import com.movie.features.comment.repository.MovieCommentRepository;
import com.movie.features.comment.service.CommentService;
import com.movie.features.comment.specification.CommentSpecification;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.security.Security;
import com.movie.shared.dto.PageFilter;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;
import com.movie.shared.constant.StaffRoles;

import java.util.UUID;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CommentServiceImpl implements CommentService {
    private final MovieCommentRepository comments;
    private final MovieRepository movies;
    private final AccountRepository accounts;
    private final CommentMapper mapper;
    private final PaginationMapper pagination;

    @Override
    public PaginationResponse<CommentResponse> publicComments(PublicCommentFilter filter) {
        return list(filter, filter.getMovieId(), null);
    }

    @Override
    public PaginationResponse<CommentResponse> search(CommentFilter filter) {
        return list(filter, filter.getMovieId(), filter.getUserId());
    }

    private PaginationResponse<CommentResponse> list(PageFilter filter, UUID movieId, UUID userId) {
        var page = comments.findAll(
                CommentSpecification.comments(movieId, userId, filter.getSearch()),
                PaginationUtils.createPageable(filter));
        return pagination.toPaginationResponse(page.map(mapper::toResponse));
    }

    @Override
    @Transactional
    public CommentResponse create(CommentRequest request, Security.Principal actor) {
        var movie = movies.findByIdAndIsDeletedFalse(request.getMovie_id())
                .orElseThrow(() -> ApiException.notFound("Movie not found"));
        var comment = new MovieComment();
        comment.setMovie(movie);
        comment.setUser(user(actor));
        comment.setContent(request.getContent());
        return mapper.toResponse(comments.saveAndFlush(comment));
    }

    @Override
    @Transactional
    public CommentResponse update(UUID id, CommentUpdateRequest request, Security.Principal actor) {
        var comment = requireComment(id);
        var user = user(actor);
        if (!isOwner(comment, user) && !StaffRoles.ADMIN.equals(user.getRole())) {
            throw ApiException.forbidden("Only the author or an administrator can edit this comment");
        }
        comment.setContent(request.getContent());
        comments.flush();
        return mapper.toResponse(comment);
    }

    @Override
    @Transactional
    public CommentResponse delete(UUID id, Security.Principal actor) {
        var comment = requireComment(id);
        var user = user(actor);
        if (!isOwner(comment, user) && !StaffRoles.ADMIN.equals(user.getRole()) && !StaffRoles.EDITOR.equals(user.getRole())) {
            throw ApiException.forbidden("Only the author or a moderator can delete this comment");
        }
        return softDelete(comment);
    }

    @Override
    public CommentResponse get(UUID id) {
        return mapper.toResponse(requireComment(id));
    }

    @Override
    @Transactional
    public CommentResponse adminDelete(UUID id) {
        return softDelete(requireComment(id));
    }

    private CommentResponse softDelete(MovieComment comment) {
        comment.softDelete();
        comments.flush();
        return mapper.toResponse(comment);
    }

    private MovieComment requireComment(UUID id) {
        return comments.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.notFound("Comment not found"));
    }

    private User user(Security.Principal actor) {
        return accounts.findActiveByLegacyId(actor.getUserId())
                .orElseThrow(() -> ApiException.notFound("User not found"));
    }

    private boolean isOwner(MovieComment comment, User user) {
        return user.getId().equals(comment.getUser().getId());
    }
}

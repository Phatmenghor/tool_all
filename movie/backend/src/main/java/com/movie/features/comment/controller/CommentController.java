package com.movie.features.comment.controller;

import com.movie.features.comment.dto.filter.PublicCommentFilter;
import com.movie.features.comment.dto.request.CommentRequest;
import com.movie.features.comment.dto.request.CommentUpdateRequest;
import com.movie.features.comment.dto.response.CommentResponse;
import com.movie.features.comment.service.CommentService;
import com.movie.security.Security;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.COMMENTS)
@RequiredArgsConstructor
public class CommentController {
    private final CommentService service;

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<CommentResponse>> publicComments(
            @Valid @RequestBody PublicCommentFilter filter) {
        return ApiResponse.success("Comments retrieved successfully", service.publicComments(filter));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CommentResponse> create(
            @Valid @RequestBody CommentRequest request,
            @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success("Comment created successfully", service.create(request, actor));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<CommentResponse> update(
            @PathVariable UUID id,
            @Valid @RequestBody CommentUpdateRequest request,
            @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success("Comment updated successfully", service.update(id, request, actor));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<CommentResponse> delete(
            @PathVariable UUID id, @AuthenticationPrincipal Security.Principal actor) {
        return ApiResponse.success("Comment deleted successfully", service.delete(id, actor));
    }
}

package com.movie.features.comment.controller;

import com.movie.features.comment.dto.filter.CommentFilter;
import com.movie.features.comment.dto.response.CommentResponse;
import com.movie.features.comment.service.CommentService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import java.util.UUID;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.ADMIN_COMMENTS)
@RequiredArgsConstructor
public class AdminCommentController {
    private final CommentService service;

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<CommentResponse>> search(
            @Valid @RequestBody CommentFilter filter) {
        return ApiResponse.success("Comments retrieved successfully", service.search(filter));
    }

    @GetMapping(ApiPaths.ID)
    public ApiResponse<CommentResponse> get(@PathVariable UUID id) {
        return ApiResponse.success("Comment retrieved successfully", service.get(id));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<CommentResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Comment deleted successfully", service.adminDelete(id));
    }
}

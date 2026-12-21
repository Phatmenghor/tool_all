package com.movie.features.middleware.media.controller;

import com.movie.features.middleware.media.constant.MediaHttp;
import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.features.middleware.media.service.MediaUploads;
import com.movie.security.Security;
import com.movie.shared.dto.ApiResponse;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Authenticated gateway to Resource Storage; the project key stays on the server. */
@RestController
@RequestMapping(MediaHttp.API_PATH)
@RequiredArgsConstructor
public class MediaGateway {
    private final MediaUploads uploads;

    @PostMapping(value = MediaHttp.UPLOAD, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(
            @Valid @ModelAttribute MediaUploadRequest request,
            @AuthenticationPrincipal Security.Principal actor) {
        return uploads.upload(request, actor.getUserId());
    }

    @PostMapping(value = MediaHttp.UPLOAD_MULTI, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> uploadMulti(
            @Valid @ModelAttribute MediaMultiUploadRequest request,
            @AuthenticationPrincipal Security.Principal actor) {
        return uploads.uploadMulti(request, actor.getUserId());
    }

    @DeleteMapping("/{id}")
    public ApiResponse<AssetResponse> delete(@PathVariable UUID id) {
        return uploads.delete(id);
    }
}

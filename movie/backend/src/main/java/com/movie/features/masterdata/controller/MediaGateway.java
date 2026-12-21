package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.request.MediaMultiUploadRequest;
import com.movie.features.masterdata.dto.request.MediaUploadRequest;
import com.movie.features.masterdata.dto.response.AssetResponse;
import com.movie.features.masterdata.dto.response.UploadResponse;
import com.movie.features.masterdata.service.MediaUploads;
import com.movie.shared.constant.MediaHttp;
import com.movie.shared.dto.ApiResponse;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
    public ApiResponse<UploadResponse> upload(@Valid @ModelAttribute MediaUploadRequest request) {
        return uploads.upload(request);
    }

    @PostMapping(value = MediaHttp.UPLOAD_MULTI, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> uploadMulti(
            @Valid @ModelAttribute MediaMultiUploadRequest request) {
        return uploads.uploadMulti(request);
    }

    @DeleteMapping("/{id}")
    public ApiResponse<AssetResponse> delete(@PathVariable UUID id) {
        return uploads.delete(id);
    }
}

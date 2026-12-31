package com.movie.features.middleware.files.controller;

import com.movie.features.middleware.files.dto.request.FileMultiUploadRequest;
import com.movie.features.middleware.files.dto.request.FileUploadRequest;
import com.movie.features.middleware.files.dto.response.AssetResponse;
import com.movie.features.middleware.files.dto.response.UploadResponse;
import com.movie.features.middleware.files.service.FileService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.constant.ApiPaths;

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
@RequestMapping(ApiPaths.FILES)
@RequiredArgsConstructor
public class FileGateway {
    private final FileService files;

    @PostMapping(value = ApiPaths.UPLOAD, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> upload(@ModelAttribute FileUploadRequest request) {
        return files.upload(request);
    }

    @PostMapping(value = ApiPaths.UPLOAD_MULTI, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadResponse> uploadMulti(@ModelAttribute FileMultiUploadRequest request) {
        return files.uploadMulti(request);
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<AssetResponse> delete(@PathVariable UUID id) {
        return files.delete(id);
    }
}

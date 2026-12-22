package com.movie.features.video.controller;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.service.VideoService;
import com.movie.shared.dto.ApiResponse;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Uploads videos to external providers and resolves provider video links for preview. */
@Validated
@RestController
@RequestMapping("/api/v1/admin/videos")
@RequiredArgsConstructor
public class VideoController {
    private final VideoService service;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadedVideo> upload(@Valid @ModelAttribute UploadRequest request) {
        return ApiResponse.success("Video submitted to the provider", service.upload(request));
    }

    @PostMapping("/preview")
    public ApiResponse<ValidationResponse> preview(@Valid @RequestBody Validate request) {
        return ApiResponse.success("Video preview resolved successfully", service.preview(request));
    }

    @GetMapping("/preview")
    public ApiResponse<ValidationResponse> previewByQuery(
            @RequestParam @NotBlank String provider,
            @RequestParam @NotBlank String url,
            @RequestParam(defaultValue = "true") boolean check) {
        return ApiResponse.success(
                "Video preview resolved successfully",
                service.preview(new Validate(provider, url, check)));
    }
}

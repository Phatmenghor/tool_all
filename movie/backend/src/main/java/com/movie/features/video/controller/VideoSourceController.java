package com.movie.features.video.controller;

import com.movie.features.middleware.providers.dto.UploadedVideo;
import com.movie.features.video.dto.request.SourceArtwork;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.request.UploadRequest;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.service.VideoSourceService;
import com.movie.shared.dto.ApiResponse;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class VideoSourceController {
    private final VideoSourceService service;

    @PostMapping(
            value = "/movies/{id}/sources/upload",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UploadedVideo> upload(
            @PathVariable long id, @Valid @ModelAttribute UploadRequest request) {
        return ApiResponse.success("Video submitted to the provider", service.upload(id, request));
    }

    @PostMapping("/sources/validate")
    public ApiResponse<ValidationResponse> validate(@Valid @RequestBody Validate request) {
        return ApiResponse.success("Source validated successfully", service.validate(request));
    }

    @GetMapping("/movies/{id}/sources")
    public ApiResponse<List<SourceResponse>> adminSources(@PathVariable long id) {
        return ApiResponse.success("Sources retrieved successfully", service.adminSources(id));
    }

    @PostMapping("/movies/{id}/sources")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<SourceResponse> addSource(
            @PathVariable long id, @Valid @RequestBody SourceInput input) {
        return ApiResponse.success("Source created successfully", service.addSource(id, input));
    }

    @PutMapping("/movies/{id}/sources/{sourceId}")
    public ApiResponse<SourceResponse> updateSource(
            @PathVariable long id,
            @PathVariable long sourceId,
            @Valid @RequestBody SourceUpdate input) {
        return ApiResponse.success(
                "Source updated successfully", service.updateSource(id, sourceId, input));
    }

    @PostMapping("/movies/{id}/sources/{sourceId}/verify")
    public ApiResponse<SourceVerificationResponse> verifySource(
            @PathVariable long id, @PathVariable long sourceId) {
        return ApiResponse.success(
                "Source verification completed", service.verifySource(id, sourceId));
    }

    @PutMapping("/movies/{id}/sources/{sourceId}/image")
    public ApiResponse<SourceResponse> updateArtwork(
            @PathVariable long id,
            @PathVariable long sourceId,
            @Valid @RequestBody SourceArtwork artwork) {
        return ApiResponse.success(
                "Source artwork updated successfully",
                service.updateArtwork(id, sourceId, artwork));
    }

    @DeleteMapping("/movies/{id}/sources/{sourceId}")
    public ApiResponse<SourceResponse> deleteSource(
            @PathVariable long id, @PathVariable long sourceId) {
        return ApiResponse.success(
                "Source deleted successfully", service.deleteSource(id, sourceId));
    }
}

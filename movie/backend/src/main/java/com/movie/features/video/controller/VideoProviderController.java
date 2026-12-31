package com.movie.features.video.controller;

import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;
import com.movie.features.video.service.VideoProviderService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_PROVIDERS)
@RequiredArgsConstructor
public class VideoProviderController {
    private final VideoProviderService service;

    @GetMapping
    public ApiResponse<List<ProviderResponse>> providers() {
        return ApiResponse.success("Providers retrieved successfully", service.providers());
    }

    @GetMapping(ApiPaths.ID)
    public ApiResponse<ProviderResponse> getProvider(@PathVariable UUID id) {
        return ApiResponse.success("Provider retrieved successfully", service.getProvider(id));
    }

    @GetMapping(ApiPaths.HEALTH)
    public ApiResponse<List<ProviderHealthResponse>> health() {
        return ApiResponse.success("Provider health retrieved successfully", service.health());
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<ProviderResponse> updateProvider(
            @PathVariable UUID id, @Valid @RequestBody ProviderUpdate update) {
        return ApiResponse.success(
                "Provider updated successfully", service.updateProvider(id, update));
    }

    @PostMapping(ApiPaths.PROVIDER_TEST)
    public ApiResponse<ProviderTestResponse> testProvider(@PathVariable UUID id) {
        return ApiResponse.success("Provider test completed", service.testProvider(id));
    }
}

package com.movie.features.video.controller;

import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.response.PlaybackResponse;
import com.movie.features.video.service.VideoPlaybackService;
import com.movie.shared.dto.ApiResponse;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class VideoPlaybackController {
    private final VideoPlaybackService service;

    @GetMapping("/movies/{id}/sources")
    public ApiResponse<PlaybackResponse> publicSources(@PathVariable long id) {
        return ApiResponse.success(
                "Playback sources retrieved successfully", service.publicSources(id));
    }

    @PostMapping("/playback/events")
    public ApiResponse<Void> playbackEvent(@Valid @RequestBody PlaybackEvent event) {
        service.playbackEvent(event);
        return ApiResponse.success("Playback event recorded");
    }
}

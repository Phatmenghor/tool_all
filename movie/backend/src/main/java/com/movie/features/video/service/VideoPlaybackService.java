package com.movie.features.video.service;

import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.response.PlaybackResponse;

public interface VideoPlaybackService {
    PlaybackResponse publicSources(long id);

    void playbackEvent(PlaybackEvent event);
}

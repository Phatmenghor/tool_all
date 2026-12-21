package com.movie.features.video.service.impl;

import static com.movie.shared.constant.VideoConstants.*;
import static com.movie.shared.constant.VideoConstants.PLAYBACK_ERROR_CODE;
import static com.movie.shared.constant.VideoConstants.PLAYBACK_EVENTS;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.response.PlaybackConfig;
import com.movie.features.video.dto.response.PlaybackResponse;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.VideoPlaybackService;
import com.movie.shared.constant.HttpErrorCode;

import lombok.RequiredArgsConstructor;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Service
@RequiredArgsConstructor
public class VideoPlaybackServiceImpl implements VideoPlaybackService {
    private final VideoRepository repository;
    private final VideoResponseAssembler responses;
    private final VideoIntegrationProperties properties;

    @Override
    public PlaybackResponse publicSources(long id) {
        var sources = repository.publicSources(id).stream().map(responses::playbackSource).toList();
        var config = properties.getPlayback();
        return new PlaybackResponse(
                new PlaybackConfig(config.getReadinessTimeoutMs(), config.getMaxRetries()),
                sources);
    }

    @Override
    public void playbackEvent(PlaybackEvent event) {
        // Reject malformed events before touching the database.
        if (event.getMovie_id() == null
                || event.getEvent_type() == null
                || !PLAYBACK_EVENTS.contains(event.getEvent_type())
                || (event.getError_code() != null
                        && !PLAYBACK_ERROR_CODE.matcher(event.getError_code()).matches())) {
            throw ApiException.badRequest("Invalid playback event");
        }

        int stored =
                repository.storePlayback(
                        event.getMovie_id(),
                        event.getSource_id(),
                        event.getEvent_type(),
                        event.getError_code());
        if (stored == 0) throw ApiException.notFound(HttpErrorCode.NOT_FOUND.getMessage());
    }

    @Scheduled(cron = "${app.video.schedule.prune-cron}")
    void prune() {
        repository.prunePlaybackEvents(
                Instant.now()
                        .minus(properties.getPlayback().getEventRetentionDays(), ChronoUnit.DAYS));
    }
}

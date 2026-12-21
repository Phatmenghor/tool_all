package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.*;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.repository.VideoQueries;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Records player events and prunes old events. */
@Component
public class PlaybackEvents {
    private static final String RECORD_NOT_FOUND = "Record not found";

    private final VideoQueries queries;
    private final VideoIntegrationProperties.Playback playback;

    /** Keeps the playback limits from the configuration. */
    public PlaybackEvents(VideoQueries queries, VideoIntegrationProperties properties) {
        this.queries = queries;
        this.playback = properties.getPlayback();
    }

    /** Validates and stores one event as telemetry. */
    public void record(PlaybackEvent event) {
        // Reject malformed events before touching the database.
        if (event.getMovie_id() == null
                || event.getEvent_type() == null
                || !PLAYBACK_EVENTS.contains(event.getEvent_type())
                || (event.getError_code() != null
                        && !PLAYBACK_ERROR_CODE.matcher(event.getError_code()).matches())) {
            throw ApiException.badRequest("Invalid playback event");
        }

        int stored =
                queries.storePlayback(
                        event.getMovie_id(),
                        event.getSource_id(),
                        event.getEvent_type(),
                        event.getError_code());
        if (stored == 0) throw ApiException.notFound(RECORD_NOT_FOUND);
    }

    @Scheduled(cron = "${app.video.schedule.prune-cron}")
    void prune() {
        queries.prunePlaybackEvents(
                java.time.Instant.now()
                        .minus(
                                playback.getEventRetentionDays(),
                                java.time.temporal.ChronoUnit.DAYS));
    }
}

package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.MAX_PRIORITY;
import static com.movie.shared.constant.VideoConstants.MIN_PRIORITY;

import com.movie.exception.ApiException;

/** Checks priorities derived from provider defaults as well as request values. */
public final class VideoPriority {
    private VideoPriority() {}

    public static void checkPriority(int priority, String code) {
        if (priority < MIN_PRIORITY || priority > MAX_PRIORITY) {
            throw ApiException.badRequest(
                    code,
                    "Priority must be between %d and %d".formatted(MIN_PRIORITY, MAX_PRIORITY));
        }
    }
}

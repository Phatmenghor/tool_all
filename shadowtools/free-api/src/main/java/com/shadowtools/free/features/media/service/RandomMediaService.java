package com.shadowtools.free.features.media.service;

import com.shadowtools.free.features.media.dto.request.RandomMediaQuery;
import com.shadowtools.free.features.media.models.RandomMediaKind;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;

/** Generated sample pictures and the sample video; open to guests. */
public interface RandomMediaService {

    /** One PNG, or a list of links to PNGs when more than one is asked for. */
    ResponseEntity<?> image(HttpServletRequest request, RandomMediaKind kind, RandomMediaQuery query);

    /** The sample video; with a movie id the movie must exist in the caller's sandbox. */
    ResponseEntity<?> video(HttpServletRequest request, Long movieId);
}

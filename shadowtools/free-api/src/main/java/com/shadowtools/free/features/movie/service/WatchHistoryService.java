package com.shadowtools.free.features.movie.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;

/** The caller's watch history. */
public interface WatchHistoryService {

    /** The history records of the caller's sandbox, for resuming playback. */
    List<ObjectNode> continueWatching(HttpServletRequest request);
}

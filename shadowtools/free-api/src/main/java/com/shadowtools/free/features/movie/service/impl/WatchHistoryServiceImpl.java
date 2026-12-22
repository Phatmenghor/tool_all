package com.shadowtools.free.features.movie.service.impl;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.movie.service.WatchHistoryService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Returns the caller's sandbox watch history for playback resumption. */
@Service
@RequiredArgsConstructor
public class WatchHistoryServiceImpl implements WatchHistoryService {

    private final ResourceRepository repository;
    private final SandboxAccess access;

    @Override
    @Transactional
    public List<ObjectNode> continueWatching(HttpServletRequest request) {
        long box = access.authorize(request, access.policy(false), "movie", "");

        return List.copyOf(repository.visible(box, "movie/histories").values());
    }
}

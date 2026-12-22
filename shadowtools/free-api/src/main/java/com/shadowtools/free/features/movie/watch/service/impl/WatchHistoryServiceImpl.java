package com.shadowtools.free.features.movie.watch.service.impl;

import com.shadowtools.free.features.movie.watch.service.WatchHistoryService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Returns the caller's sandbox watch history for playback resumption. */
@Service
@RequiredArgsConstructor
public class WatchHistoryServiceImpl implements WatchHistoryService {
    private final ResourceRepository repository;
    private final SandboxAccess access;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, "movie", "");
        return ok(repository.visible(box, "movie/histories").values(), 200);
    }
}

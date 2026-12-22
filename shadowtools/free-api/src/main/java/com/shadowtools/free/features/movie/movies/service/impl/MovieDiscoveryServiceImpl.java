package com.shadowtools.free.features.movie.movies.service.impl;

import com.shadowtools.free.features.movie.movies.service.MovieDiscoveryService;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Comparator;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Serves movie discovery lists from sandbox-visible records. */
@Service
@RequiredArgsConstructor
public class MovieDiscoveryServiceImpl implements MovieDiscoveryService {
    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> list(String tail, HttpServletRequest request) {
        String base = "movie/movies";
        String module = base.split("/")[0];
        var policy = access.policy(false);
        long box = access.authorize(request, policy, module, base);
        var rows = repository.visible(box, base);
        String sort =
                switch (tail) {
                    case "/latest" -> "releaseDate";
                    case "/top-rated" -> "rating";
                    default -> "views";
                };
        var order =
                Comparator.comparing(
                        (ObjectNode row) ->
                                sort.equals("releaseDate")
                                        ? row.path(sort).asText()
                                        : String.format("%010d", row.path(sort).asInt()));
        return ok(
                rows.values().stream()
                        .filter(
                                row ->
                                        !tail.equals("/featured")
                                                || row.path("featured").asBoolean())
                        .sorted(order.reversed())
                        .limit(20)
                        .toList(),
                200);
    }
}

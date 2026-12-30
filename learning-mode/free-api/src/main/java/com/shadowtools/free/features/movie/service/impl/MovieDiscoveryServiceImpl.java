package com.shadowtools.free.features.movie.service.impl;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.movie.models.MovieListing;
import com.shadowtools.free.features.movie.service.MovieDiscoveryService;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Serves movie lists from the movies visible in the caller's sandbox. */
@Service
@RequiredArgsConstructor
public class MovieDiscoveryServiceImpl implements MovieDiscoveryService {

    private final SandboxAccess access;
    private final ResourceRepository repository;

    @Override
    @Transactional
    public List<ObjectNode> list(HttpServletRequest request, MovieListing listing) {
        long box = access.authorize(request, access.policy(false), "movie", "movie/movies");
        String field = listing.sortField();

        // Dates sort as text; counts and ratings sort as zero-padded numbers
        Comparator<ObjectNode> order = Comparator.comparing(row -> field.equals("releaseDate") ? row.path(field).asText() : String.format("%010d", row.path(field).asInt()));

        return repository.visible(box, "movie/movies").values().stream()
                .filter(row -> !listing.isFeaturedOnly() || row.path("featured").asBoolean())
                .sorted(order.reversed())
                .limit(20)
                .toList();
    }
}

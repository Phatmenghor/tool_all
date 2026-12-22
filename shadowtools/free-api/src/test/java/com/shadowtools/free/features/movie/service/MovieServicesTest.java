package com.shadowtools.free.features.movie.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import com.shadowtools.free.features.movie.models.MovieListing;
import com.shadowtools.free.features.movie.service.impl.MovieDiscoveryServiceImpl;
import com.shadowtools.free.features.movie.service.impl.WatchHistoryServiceImpl;

class MovieServicesTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final SandboxAccess access = mock(SandboxAccess.class);
    private final ResourceRepository repository = mock(ResourceRepository.class);
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    private ObjectNode movie(long id, int views, int rating, String date, boolean featured) {
        return JSON.createObjectNode().put("id", id).put("views", views).put("rating", rating).put("releaseDate", date).put("featured", featured);
    }

    private void movies() {
        when(access.policy(false)).thenReturn(new Policy());
        when(access.authorize(any(), any(), any(), any())).thenReturn(5L);
        var rows = new TreeMap<Long, ObjectNode>();
        rows.put(1L, movie(1, 100, 3, "2024-01-01", false));
        rows.put(2L, movie(2, 900, 5, "2020-01-01", true));
        rows.put(3L, movie(3, 500, 4, "2026-06-01", true));
        when(repository.visible(5L, "movie/movies")).thenReturn(rows);
    }

    private List<Long> ids(List<ObjectNode> list) {
        return list.stream().map(m -> m.path("id").asLong()).toList();
    }

    @Test
    void everyListSortsByItsOwnField() {
        movies();
        var service = new MovieDiscoveryServiceImpl(access, repository);

        assertThat(ids(service.list(request, MovieListing.TRENDING))).containsExactly(2L, 3L, 1L);
        assertThat(ids(service.list(request, MovieListing.LATEST))).containsExactly(3L, 1L, 2L);
        assertThat(ids(service.list(request, MovieListing.TOP_RATED))).containsExactly(2L, 3L, 1L);
    }

    @Test
    void featuredKeepsOnlyFeaturedMovies() {
        movies();

        assertThat(ids(new MovieDiscoveryServiceImpl(access, repository).list(request, MovieListing.FEATURED))).containsExactly(2L, 3L);
    }

    @Test
    void continueWatchingReturnsTheSandboxHistory() {
        when(access.policy(false)).thenReturn(new Policy());
        when(access.authorize(any(), any(), any(), any())).thenReturn(5L);
        when(repository.visible(5L, "movie/histories")).thenReturn(new TreeMap<>(Map.of(1L, JSON.createObjectNode().put("id", 1))));

        assertThat(new WatchHistoryServiceImpl(repository, access).continueWatching(request)).hasSize(1);
    }
}

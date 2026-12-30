package com.shadowtools.free.features.movie.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.movie.models.MovieListing;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;

/** Ready-made movie lists. */
public interface MovieDiscoveryService {

    /** The 20 movies of a list, best first. */
    List<ObjectNode> list(HttpServletRequest request, MovieListing listing);
}

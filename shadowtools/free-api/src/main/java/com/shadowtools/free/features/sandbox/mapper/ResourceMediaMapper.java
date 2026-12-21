package com.shadowtools.free.features.sandbox.mapper;

import com.fasterxml.jackson.databind.node.ObjectNode;

/** Adds media fields to sandbox resource records. */
public final class ResourceMediaMapper {
    private ResourceMediaMapper() {}

    public static void apply(String base, ObjectNode row, long id) {
        switch (base) {
            case "users" -> row.put("avatar", "/api/v1/random/avatar?seed=" + id);
            case "movie/movies" ->
                    row.put("poster", "/api/v1/random/movie-poster?seed=" + id)
                            .put("video", "/api/v1/movie/movies/" + id + "/stream");
            case "ecommerce/products" ->
                    row.put("thumbnail", "/api/v1/random/product-image?seed=" + id);
        }
    }
}

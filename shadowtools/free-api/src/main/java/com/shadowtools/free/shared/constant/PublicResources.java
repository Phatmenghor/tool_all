package com.shadowtools.free.shared.constant;

import java.util.Set;

public final class PublicResources {
    private PublicResources() {}

    public static final Set<String> GUEST_READABLE =
            Set.of(
                    "ecommerce/categories",
                    "ecommerce/brands",
                    "ecommerce/products",
                    "ecommerce/reviews",
                    "ecommerce/banners",
                    "movie/movies",
                    "movie/genres",
                    "movie/countries",
                    "movie/actors",
                    "movie/directors",
                    "movie/ratings",
                    "movie/reviews",
                    "movie/comments",
                    "movie/banners");
}

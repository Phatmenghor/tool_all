package com.shadowtools.free.shared.component;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Media fields come back as full links built from the configured public address. */
class PublicLinkAdviceTest extends ApiTestSupport {
    private static final String BASE = "https://api.example.com/api/v1/";

    @Test
    void mediaFieldsAreFullLinksInListsSingleRecordsAndRandomLinks() throws Exception {
        JsonNode product = call("GET", "ecommerce/products/1").expect(200).path("data");
        assertThat(product.path("thumbnail").asText()).isEqualTo(BASE + "random/product-image?seed=1");

        JsonNode movie = call("GET", "movie/movies").expect(200).path("data").get(0);
        assertThat(movie.path("poster").asText()).isEqualTo(BASE + "random/movie-poster?seed=1");
        assertThat(movie.path("video").asText()).isEqualTo(BASE + "movie/movies/1/stream");

        JsonNode links = call("GET", "random/avatar?count=2").expect(200).path("data");
        assertThat(links).hasSize(2);
        links.forEach(link -> assertThat(link.asText()).startsWith(BASE + "random/avatar?seed=").doesNotContain("+"));
    }

    @Test
    void patchKeepsFullLinksAndLeavesOtherTextAlone() throws Exception {
        String key = newKey().getSecret();

        JsonNode patched = call("PATCH", "ecommerce/products/2")
                .key(key)
                .body(Map.of("name", "/api/v1/not-a-link", "thumbnail", BASE + "random/product-image?seed=2"))
                .expect(200)
                .path("data");
        assertThat(patched.path("name").asText()).isEqualTo("/api/v1/not-a-link");
        assertThat(patched.path("thumbnail").asText()).isEqualTo(BASE + "random/product-image?seed=2");

        JsonNode again = call("GET", "ecommerce/products/2").key(key).expect(200).path("data");
        assertThat(again.path("thumbnail").asText()).isEqualTo(BASE + "random/product-image?seed=2");
    }
}

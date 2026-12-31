package com.shadowtools.features.catalog.shortlink.dto.response;

import java.util.List;

/** Result of a create call; {@code links} keeps the order of the request. */
public record ShortLinkCreateResponse(List<Item> links, int created, int failed) {

    /**
     * One input URL. On success {@code code}, {@code shortUrl} and the one-time {@code manageToken}
     * are set; on failure {@code error} holds a fixed code and the others are null.
     */
    public record Item(
            String url,
            boolean ok,
            String code,
            String shortUrl,
            String expiresAt,
            boolean passwordProtected,
            String manageToken,
            String error) {}
}

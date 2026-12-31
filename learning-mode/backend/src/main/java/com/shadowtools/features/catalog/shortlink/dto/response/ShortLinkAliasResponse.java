package com.shadowtools.features.catalog.shortlink.dto.response;

/** {@code reason} is null when available, else INVALID, RESERVED or TAKEN. */
public record ShortLinkAliasResponse(String alias, boolean available, String reason) {}

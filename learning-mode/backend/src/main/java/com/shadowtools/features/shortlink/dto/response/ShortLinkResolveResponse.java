package com.shadowtools.features.shortlink.dto.response;

public record ShortLinkResolveResponse(String code, String url, String expiresAt) {}

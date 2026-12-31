package com.shadowtools.features.catalog.masterdata.dto.response;

/** An old top-level category slug and the node path that replaced it. */
public record CategoryRedirectResponse(String oldSlug, String path) {}

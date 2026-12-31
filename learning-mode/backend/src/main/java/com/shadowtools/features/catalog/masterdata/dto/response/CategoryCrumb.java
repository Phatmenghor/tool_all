package com.shadowtools.features.catalog.masterdata.dto.response;

/** One step of a breadcrumb trail, from the top category down. */
public record CategoryCrumb(String name, String slug, String path, int level) {}

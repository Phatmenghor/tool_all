package com.shadowtools.features.usage.dto.response;

import lombok.Value;

/** Views of one catalog (category). */
@Value
public class CatalogViews {

    String catalogSlug;
    long views;
}

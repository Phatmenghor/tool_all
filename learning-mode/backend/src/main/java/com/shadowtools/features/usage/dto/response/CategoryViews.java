package com.shadowtools.features.usage.dto.response;

import lombok.Value;

/** Views of one category (category). */
@Value
public class CategoryViews {

    String categorySlug;
    long views;
}

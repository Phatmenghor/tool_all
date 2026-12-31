package com.shadowtools.features.engagement.usage.dto.response;

import lombok.Value;

/** One row of a popular or trending list. */
@Value
public class ToolRank {

    int rank;
    String slug;
    String name;
    String categorySlug;
    long views;
    /** Views in the window before this one (trending only, otherwise 0). */
    long previousViews;
    /** Growth in percent against the previous window; empty when there was nothing before. */
    Double growthPercent;
}

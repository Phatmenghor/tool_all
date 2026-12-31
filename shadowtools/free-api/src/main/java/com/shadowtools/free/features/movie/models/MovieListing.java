package com.shadowtools.free.features.movie.models;

/** The ready-made movie lists: what each one sorts by and whether it keeps only featured movies. */
public enum MovieListing {
    TRENDING("views", false),
    POPULAR("views", false),
    LATEST("releaseDate", false),
    FEATURED("views", true),
    TOP_RATED("rating", false);

    private final String sortField;
    private final boolean featuredOnly;

    MovieListing(String sortField, boolean featuredOnly) {
        this.sortField = sortField;
        this.featuredOnly = featuredOnly;
    }

    public String sortField() {
        return sortField;
    }

    public boolean isFeaturedOnly() {
        return featuredOnly;
    }
}

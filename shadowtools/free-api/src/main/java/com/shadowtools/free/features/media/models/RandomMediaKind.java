package com.shadowtools.free.features.media.models;

/** The kinds of generated sample picture and their shape. */
public enum RandomMediaKind {
    AVATAR(240, 240, true),
    IMAGE(480, 240, false),
    PRODUCT_IMAGE(480, 240, false),
    MOVIE_POSTER(240, 360, true),
    MOVIE_COVER(480, 240, false),
    BANNER(480, 240, false);

    private final int defaultWidth;
    private final int defaultHeight;
    private final boolean portrait;

    RandomMediaKind(int defaultWidth, int defaultHeight, boolean portrait) {
        this.defaultWidth = defaultWidth;
        this.defaultHeight = defaultHeight;
        this.portrait = portrait;
    }

    public int defaultWidth() {
        return defaultWidth;
    }

    public int defaultHeight() {
        return defaultHeight;
    }

    /** Portrait kinds (avatar, poster) are taller than wide. */
    public boolean isPortrait() {
        return portrait;
    }
}

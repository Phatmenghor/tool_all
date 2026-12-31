package com.resourcestorage.shared.constant;

public final class Patterns {
    public static final String IMAGE_SIZE_PARAM = "small|sm|medium|md|large|original|o";
    public static final String NOT_BLANK = "(?s).*\\P{javaWhitespace}.*";
    public static final String PROJECT_STATUS = "(?i)ACTIVE|INACTIVE";
    public static final String OPTIONAL_PROJECT_STATUS = "^(?i)(ACTIVE|INACTIVE)?$";
    public static final String UNSAFE_FILENAME_CHARS = "[^\\p{L}\\p{N}. _-]";
    public static final String COMBINING_MARKS = "\\p{M}+";
    public static final String NON_ALPHANUMERIC_RUN = "[^a-z0-9]+";
    public static final String EDGE_DASH = "^-|-$";
    public static final String TRAILING_DASH = "-$";
    public static final String DOT_SEPARATOR = "[.]";

    private Patterns() {}
}

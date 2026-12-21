package com.resourcestorage.shared.enums;

public enum ImageSize {
    SMALL("sm"),
    MEDIUM("md"),
    ORIGINAL("o");

    private final String code;

    ImageSize(String code) {
        this.code = code;
    }

    /** Short name used as the JSON key and in image links: sm, md, o. */
    public String code() {
        return code;
    }
}

package com.shadowtools.features.catalog.shortlink.constant;

/** Route patterns for anonymous short links. */
public final class ShortLinkConstants {
    private ShortLinkConstants() {}

    /** Any code except the literal "alias", so /alias/{alias} is never ambiguous (e.g. alias "manage"). */
    public static final String CODE = "(?!alias$)[A-Za-z0-9_-]{1,64}";

    public static final String CODE_PATH = "/{code:" + CODE + "}";
    public static final String RESOLVE = CODE_PATH + "/resolve";
    public static final String MANAGE = CODE_PATH + "/manage";
    public static final String ALIAS = "/alias/{alias}";
}

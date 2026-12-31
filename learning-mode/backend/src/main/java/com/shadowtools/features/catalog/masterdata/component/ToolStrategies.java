package com.shadowtools.features.catalog.masterdata.component;

/** Execution strategy identifiers stored in the category and exposed through the API. */
public final class ToolStrategies {

    private ToolStrategies() {}

    /** Runs in the visitor's browser; the engine is listed in the client manifest. */
    public static final String CLIENT_SIDE = "CLIENT_SIDE";

    /** Runs through the free-api service. */
    public static final String SERVER_API = "SERVER_API";
}

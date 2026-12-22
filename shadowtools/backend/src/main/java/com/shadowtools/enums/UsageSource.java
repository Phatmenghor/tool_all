package com.shadowtools.enums;

/** Where a tool opening came from. */
public enum UsageSource {
    /** Typed the address, a bookmark or an external link. */
    DIRECT,
    /** Clicked in a catalog or category list. */
    CATALOG,
    /** Clicked in the search results. */
    SEARCH,
    /** Opened from a share link. */
    SHARE,
    /** Opened from a related tool, recent tools or favorites. */
    RELATED,
    /** Created by staff in the admin console. */
    MANUAL
}

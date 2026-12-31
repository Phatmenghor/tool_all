package com.shadowtools.features.platform.settings.constant;

import com.shadowtools.shared.constants.ApiPaths;

/** Request paths of the settings endpoints. */
public final class SettingsPaths {
    private SettingsPaths() {}

    public static final String PUBLIC = ApiPaths.PUBLIC + "/settings";
    public static final String ADMIN = ApiPaths.ADMIN + "/settings";
    public static final String ADMIN_ALL = ADMIN + "/all";
    public static final String ADMIN_BY_KEY = ADMIN + "/{key}";
}

package com.shadowtools.shared.constants;

/** Base request paths shared by controllers, security rules and rate limiting. */
public final class ApiPaths {
    private ApiPaths() {}

    public static final String API_V1 = "/api/v1";
    public static final String API_PREFIX = "/api/";

    public static final String PUBLIC = API_V1 + "/public";
    public static final String ADMIN = API_V1 + "/admin";

    public static final String AUTH = API_V1 + "/auth";
    public static final String AUTH_LOGIN = AUTH + "/login";
    public static final String AUTH_REGISTER = AUTH + "/register";
    public static final String AUTH_REFRESH = AUTH + "/refresh";
    public static final String AUTH_GOOGLE = AUTH + "/google";

    public static final String USERS = API_V1 + "/users";
    public static final String ACCOUNT = API_V1 + "/account";
    public static final String FILES = API_V1 + "/files";

    public static final String PUBLIC_ALL = PUBLIC + "/**";
    public static final String ADMIN_ALL = ADMIN + "/**";

    public static final String ADMIN_USERS = ADMIN + "/users";
    public static final String ADMIN_ROLES = ADMIN + "/roles";
    public static final String ADMIN_TOOLS = ADMIN + "/tools";
    public static final String ADMIN_CATEGORIES = ADMIN + "/categories";
    public static final String ADMIN_DASHBOARD = ADMIN + "/dashboard";
    public static final String ADMIN_FEEDBACK = ADMIN + "/feedback";
    public static final String ADMIN_TOOL_USAGE = ADMIN + "/tool-usage";

    public static final String PUBLIC_TOOLS = PUBLIC + "/tools";
    public static final String PUBLIC_SHORT_LINKS = PUBLIC + "/short-links";
    public static final String PUBLIC_SCAN = PUBLIC + "/scan";
    public static final String PUBLIC_FEEDBACK = PUBLIC + "/feedback";
    public static final String PUBLIC_TOOL_USAGE = PUBLIC + "/tool-usage";

    public static final String OPENAPI_DOCS = "/v3/api-docs/**";
    public static final String SWAGGER_UI = "/swagger-ui/**";
    public static final String SWAGGER_UI_PAGE = "/swagger-ui.html";

    public static final String ACTUATOR = "/actuator";
    public static final String ACTUATOR_ALL = ACTUATOR + "/**";
    public static final String ACTUATOR_HEALTH = ACTUATOR + "/health";
    public static final String ACTUATOR_HEALTH_ALL = ACTUATOR_HEALTH + "/**";
    public static final String ACTUATOR_HEALTH_LIVENESS = ACTUATOR_HEALTH + "/liveness";
    public static final String ACTUATOR_HEALTH_READINESS = ACTUATOR_HEALTH + "/readiness";
    public static final String ACTUATOR_INFO = ACTUATOR + "/info";
    public static final String ACTUATOR_PROMETHEUS = ACTUATOR + "/prometheus";
}
